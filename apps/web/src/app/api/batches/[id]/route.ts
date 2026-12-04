import { NextResponse } from "next/server";
import fsp from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";
import { enqueueVideoRenderJob } from "@/lib/queue";
import { getStorageRoot } from "@/lib/storage";
import {
  BATCH_JOB_INCLUDE,
  recomputeBatchState,
  serializeBatchJob,
} from "@/lib/batch-jobs";

const batchActionSchema = z.object({
  action: z.enum(["PAUSE", "RESUME", "CANCEL_ALL", "RETRY_FAILED"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.batchJob.findFirst({
    where: { id, userId: session.userId },
    include: { renderJobs: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Batch job not found" }, { status: 404 });
  }

  const body = await request.json();
  const parsed = batchActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid batch action" }, { status: 400 });
  }

  const { action } = parsed.data;

  if (action === "PAUSE") {
    await prisma.$transaction([
      prisma.renderJob.updateMany({
        where: { batchJobId: id, status: { in: ["QUEUED", "PENDING"] } },
        data: { status: "PAUSED" },
      }),
      prisma.batchJob.update({
        where: { id },
        data: { status: "PAUSED" },
      }),
    ]);
  } else if (action === "RESUME") {
    const pausedJobs = await prisma.renderJob.findMany({
      where: { batchJobId: id, status: "PAUSED" },
    });

    await prisma.renderJob.updateMany({
      where: { batchJobId: id, status: "PAUSED" },
      data: { status: "QUEUED" },
    });
    await recomputeBatchState(id);

    for (const j of pausedJobs) {
      await enqueueVideoRenderJob({
        renderJobId: j.id,
        requestedStrategy:
          j.strategy === "FFMPEG_FAST_PATH" || j.strategy === "REMOTION"
            ? j.strategy
            : "AUTO",
      });
    }
  } else if (action === "CANCEL_ALL") {
    await prisma.renderJob.updateMany({
      where: {
        batchJobId: id,
        status: { in: ["PENDING", "QUEUED", "PAUSED", "RUNNING"] },
      },
      data: { status: "CANCELLED", errorMessage: "Batch cancelled by user" },
    });
    await recomputeBatchState(id);
  } else if (action === "RETRY_FAILED") {
    const retryable = await prisma.renderJob.findMany({
      where: { batchJobId: id, status: { in: ["FAILED", "CANCELLED"] } },
    });
    for (const j of retryable) {
      await prisma.renderJob.update({
        where: { id: j.id },
        data: {
          status: "QUEUED",
          progress: 0,
          currentFrame: 0,
          errorMessage: null,
          retryCount: j.retryCount + 1,
          startedAt: null,
          completedAt: null,
        },
      });
      await enqueueVideoRenderJob({
        renderJobId: j.id,
        requestedStrategy:
          j.strategy === "FFMPEG_FAST_PATH" || j.strategy === "REMOTION"
            ? j.strategy
            : "AUTO",
      });
    }
    await recomputeBatchState(id);
  }

  const updated = await prisma.batchJob.findUniqueOrThrow({
    where: { id },
    include: BATCH_JOB_INCLUDE,
  });

  return NextResponse.json({ batch: serializeBatchJob(updated) });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.batchJob.findFirst({
    where: { id, userId: session.userId },
    include: { renderJobs: { include: { video: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Batch job not found" }, { status: 404 });
  }

  if (existing.renderJobs.some((j) => j.status === "RUNNING")) {
    return NextResponse.json(
      { error: "Cancel running jobs before deleting this batch" },
      { status: 400 }
    );
  }

  const storageRoot = path.resolve(getStorageRoot());
  for (const job of existing.renderJobs) {
    if (job.video?.filePath) {
      const full = path.resolve(storageRoot, job.video.filePath);
      if (full.startsWith(storageRoot)) {
        await fsp.rm(full, { force: true }).catch(() => {});
      }
      await prisma.video.delete({ where: { id: job.video.id } }).catch(() => {});
    }
  }

  await prisma.renderJob.deleteMany({ where: { batchJobId: id } });
  await prisma.batchJob.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}
