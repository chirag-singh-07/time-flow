import { NextResponse } from "next/server";
import { prisma } from "@timeflow/db";
import { computeTotalFrames, createRenderJobSchema } from "@timeflow/shared";
import { getSession } from "@/lib/auth";
import { enqueueVideoRenderJob } from "@/lib/queue";
import { RENDER_JOB_INCLUDE, serializeRenderJob } from "@/lib/render-jobs";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const jobs = await prisma.renderJob.findMany({
    where: { userId: session.userId },
    include: RENDER_JOB_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ jobs: jobs.map(serializeRenderJob) });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createRenderJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid render request" },
        { status: 400 }
      );
    }

    const timerConfig = await prisma.timerConfiguration.findFirst({
      where: { id: parsed.data.timerConfigId, userId: session.userId },
    });
    if (!timerConfig) {
      return NextResponse.json({ error: "Timer configuration not found" }, { status: 404 });
    }

    const durationSeconds =
      parsed.data.durationOverrideSeconds ?? timerConfig.durationSeconds;
    const fps = parsed.data.fps ?? timerConfig.fps;
    const resolution = parsed.data.resolution ?? timerConfig.resolution;
    const aspectRatio = parsed.data.aspectRatio ?? timerConfig.aspectRatio;
    const totalFrames = computeTotalFrames(durationSeconds, fps);

    const job = await prisma.renderJob.create({
      data: {
        userId: session.userId,
        timerConfigId: timerConfig.id,
        status: "QUEUED",
        strategy: parsed.data.strategy,
        progress: 0,
        currentFrame: 0,
        totalFrames,
        fps,
        resolution,
        aspectRatio,
        bitrateKbps: parsed.data.bitrateKbps,
      },
      include: RENDER_JOB_INCLUDE,
    });

    const queueMode = await enqueueVideoRenderJob({
      renderJobId: job.id,
      requestedStrategy: parsed.data.strategy,
      durationOverrideSeconds: durationSeconds,
      titleOverride: parsed.data.title,
      priority: parsed.data.priority,
    });

    return NextResponse.json(
      { job: serializeRenderJob(job), queueMode },
      { status: 201 }
    );
  } catch (error) {
    console.error("[RenderJobs POST Error]", error);
    return NextResponse.json({ error: "Failed to enqueue render job" }, { status: 500 });
  }
}
