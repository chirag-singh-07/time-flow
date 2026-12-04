import { NextResponse } from "next/server";
import { prisma } from "@timeflow/db";
import { applicationSettingsSchema } from "@timeflow/shared";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await prisma.applicationSettings.upsert({
    where: { userId: session.userId },
    update: {},
    create: { userId: session.userId },
    select: {
      id: true,
      defaultResolution: true,
      defaultFps: true,
      defaultBitrateKbps: true,
      defaultStyle: true,
      defaultAudioMode: true,
      defaultVisibility: true,
      publishingTimezone: true,
      storagePath: true,
      renderConcurrency: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({ settings });
}

export async function PATCH(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const parsed = applicationSettingsSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid settings" },
      { status: 400 }
    );
  }

  const updated = await prisma.applicationSettings.upsert({
    where: { userId: session.userId },
    update: parsed.data,
    create: { userId: session.userId, ...parsed.data },
    select: {
      id: true,
      defaultResolution: true,
      defaultFps: true,
      defaultBitrateKbps: true,
      defaultStyle: true,
      defaultAudioMode: true,
      defaultVisibility: true,
      publishingTimezone: true,
      storagePath: true,
      renderConcurrency: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({ settings: updated });
}
