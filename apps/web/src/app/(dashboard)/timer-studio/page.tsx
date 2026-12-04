import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@timeflow/db";
import type {
  AspectRatio,
  AudioSettings,
  ResolutionPreset,
  TimerCustomization,
  TimerStyle,
} from "@timeflow/shared";
import { getSession } from "@/lib/auth";
import {
  TimerStudioClient,
  type AudioAssetRecord,
  type SavedTimerRecord,
  type TemplateRecord,
} from "@/components/timer/TimerStudioClient";

export default async function TimerStudioPage({
  searchParams,
}: {
  searchParams: Promise<{ templateId?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const resolvedParams = await searchParams;

  const [timers, templates, audioAssets] = await Promise.all([
    prisma.timerConfiguration.findMany({
      where: { userId: session.userId },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.timerTemplate.findMany({
      where: { OR: [{ isSystem: true }, { userId: session.userId }] },
      orderBy: [{ isSystem: "asc" }, { category: "asc" }, { name: "asc" }],
    }),
    prisma.audioAsset.findMany({
      where: { OR: [{ isSystem: true }, { userId: session.userId }] },
      orderBy: [{ isSystem: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const initialTimers: SavedTimerRecord[] = timers.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    durationSeconds: t.durationSeconds,
    style: t.style as TimerStyle,
    resolution: t.resolution as ResolutionPreset,
    aspectRatio: t.aspectRatio as AspectRatio,
    fps: t.fps,
    customization: t.customization as unknown as TimerCustomization,
    audioSettings: t.audioSettings as unknown as AudioSettings,
    templateId: t.templateId,
    updatedAt: t.updatedAt.toISOString(),
  }));

  const mappedTemplates: TemplateRecord[] = templates.map((tpl) => ({
    id: tpl.id,
    name: tpl.name,
    description: tpl.description,
    category: tpl.category,
    style: tpl.style as TimerStyle,
    customization: tpl.customization as unknown as TimerCustomization,
    isSystem: tpl.isSystem,
  }));

  const mappedAudio: AudioAssetRecord[] = audioAssets.map((a) => ({
    id: a.id,
    name: a.name,
    category: a.category,
    fileSizeBytes: a.fileSizeBytes,
    isSystem: a.isSystem,
  }));

  return (
    <TimerStudioClient
      initialTimers={initialTimers}
      templates={mappedTemplates}
      initialAudioAssets={mappedAudio}
      initialTemplateId={resolvedParams.templateId ?? null}
    />
  );
}
