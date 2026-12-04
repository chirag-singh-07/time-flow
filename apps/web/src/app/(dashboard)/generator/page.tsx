import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@timeflow/db";
import type { AspectRatio, ResolutionPreset } from "@timeflow/shared";
import { getSession } from "@/lib/auth";
import { RENDER_JOB_INCLUDE, serializeRenderJob } from "@/lib/render-jobs";
import {
  VideoGeneratorClient,
  type TimerOption,
} from "@/components/generator/VideoGeneratorClient";

export default async function VideoGeneratorPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [timers, jobs] = await Promise.all([
    prisma.timerConfiguration.findMany({
      where: { userId: session.userId },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        name: true,
        style: true,
        durationSeconds: true,
        resolution: true,
        aspectRatio: true,
        fps: true,
      },
    }),
    prisma.renderJob.findMany({
      where: { userId: session.userId },
      include: RENDER_JOB_INCLUDE,
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  const mappedTimers: TimerOption[] = timers.map((t) => ({
    ...t,
    resolution: t.resolution as ResolutionPreset,
    aspectRatio: t.aspectRatio as AspectRatio,
  }));

  return <VideoGeneratorClient timers={mappedTimers} initialJobs={jobs.map(serializeRenderJob)} />;
}
