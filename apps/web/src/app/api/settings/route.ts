import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@timeflow/db";
import { applicationSettingsSchema, encryptSecret } from "@timeflow/shared";
import { getSession } from "@/lib/auth";

const settingsPatchSchema = applicationSettingsSchema.partial().extend({
  nvidiaApiKey: z.string().trim().max(300).optional(),
  openAiApiKey: z.string().trim().max(300).optional(),
  geminiApiKey: z.string().trim().max(300).optional(),
  clearNvidiaKey: z.boolean().optional(),
  clearOpenAiKey: z.boolean().optional(),
  clearGeminiKey: z.boolean().optional(),
});

function formatPublicSettings(s: {
  id: string;
  defaultResolution: string;
  defaultFps: number;
  defaultBitrateKbps: number;
  defaultStyle: string;
  defaultAudioMode: string;
  defaultVisibility: string;
  publishingTimezone: string;
  storagePath: string;
  renderConcurrency: number;
  encryptedNvidiaKey: string | null;
  encryptedOpenAiKey: string | null;
  encryptedGeminiKey: string | null;
  updatedAt: Date;
}) {
  return {
    id: s.id,
    defaultResolution: s.defaultResolution,
    defaultFps: s.defaultFps,
    defaultBitrateKbps: s.defaultBitrateKbps,
    defaultStyle: s.defaultStyle,
    defaultAudioMode: s.defaultAudioMode,
    defaultVisibility: s.defaultVisibility,
    publishingTimezone: s.publishingTimezone,
    storagePath: s.storagePath,
    renderConcurrency: s.renderConcurrency,
    hasNvidiaKey: Boolean(s.encryptedNvidiaKey || process.env.NVIDIA_API_KEY),
    hasOpenAiKey: Boolean(s.encryptedOpenAiKey || process.env.OPENAI_API_KEY),
    hasGeminiKey: Boolean(s.encryptedGeminiKey || process.env.GEMINI_API_KEY),
    updatedAt: s.updatedAt,
  };
}

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await prisma.applicationSettings.upsert({
    where: { userId: session.userId },
    update: {},
    create: { userId: session.userId },
  });

  return NextResponse.json({ settings: formatPublicSettings(settings) });
}

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = settingsPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings" },
      { status: 400 }
    );
  }

  const {
    nvidiaApiKey,
    openAiApiKey,
    geminiApiKey,
    clearNvidiaKey,
    clearOpenAiKey,
    clearGeminiKey,
    ...baseSettings
  } = parsed.data;

  const encKey = process.env.ENCRYPTION_KEY || "";
  const extraData: {
    encryptedNvidiaKey?: string | null;
    encryptedOpenAiKey?: string | null;
    encryptedGeminiKey?: string | null;
  } = {};

  if (clearNvidiaKey) {
    extraData.encryptedNvidiaKey = null;
  } else if (nvidiaApiKey) {
    extraData.encryptedNvidiaKey = encryptSecret(nvidiaApiKey, encKey);
  }

  if (clearOpenAiKey) {
    extraData.encryptedOpenAiKey = null;
  } else if (openAiApiKey) {
    extraData.encryptedOpenAiKey = encryptSecret(openAiApiKey, encKey);
  }

  if (clearGeminiKey) {
    extraData.encryptedGeminiKey = null;
  } else if (geminiApiKey) {
    extraData.encryptedGeminiKey = encryptSecret(geminiApiKey, encKey);
  }

  const updated = await prisma.applicationSettings.upsert({
    where: { userId: session.userId },
    update: { ...baseSettings, ...extraData },
    create: { userId: session.userId, ...baseSettings, ...extraData },
  });

  return NextResponse.json({ settings: formatPublicSettings(updated) });
}
