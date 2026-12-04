import { NextResponse } from "next/server";
import fsp from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";
import { recomputeBatchState } from "@/lib/batch-jobs";
import { enqueueVideoRenderJob } from "@/lib/queue";
import { getStorageRoot } from "@/lib/storage";

const actionSchema = z.object({
  action: z.enum(["CANCEL", "RETRY"]),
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
  const existing = await prisma.renderJob.findFirst({
    where: { id, userId: session.userId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Render job not found" }, { status: 404 });
  }

  const body = await request.json();
  const parsed = actionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  if (parsed.data.action === "CANCEL") {
    if (existing.status === "COMPLETED") {
      return NextResponse.json({ error: "Cannot cancel completed job" }, { status: 400 });
    }
    const updated = await prisma.renderJob.update({
      where: { id },
      data: { status: "CANCELLED", errorMessage: "Cancelled by user" },
    });
    if (updated.batchJobId) {
      await recomputeBatchState(updated.batchJobId);
    }
    return NextResponse.json({ job: updated });
  }

  // RETRY
  if (existing.status !== "FAILED" && existing.status !== "CANCELLED") {
    return NextResponse.json(
      { error: "Only failed or cancelled jobs can be retried" },
      { status: 400 }
    );
  }

  const updated = await prisma.renderJob.update({
    where: { id },
    data: {
      status: "QUEUED",
      progress: 0,
      currentFrame: 0,
      errorMessage: null,
      retryCount: existing.retryCount + 1,
      startedAt: null,
      completedAt: null,
    },
  });
  if (updated.batchJobId) {
    await recomputeBatchState(updated.batchJobId);
  }

  await enqueueVideoRenderJob({
    renderJobId: updated.id,
    requestedStrategy:
      updated.strategy === "FFMPEG_FAST_PATH" || updated.strategy === "REMOTION"
        ? updated.strategy
        : "AUTO",
  });

  return NextResponse.json({ job: updated });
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
  const existing = await prisma.renderJob.findFirst({
    where: { id, userId: session.userId },
    include: { video: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Render job not found" }, { status: 404 });
  }

  if (existing.status === "RUNNING") {
    return NextResponse.json(
      { error: "Cancel the running job before deleting it" },
      { status: 400 }
    );
  }

  if (existing.video?.filePath) {
    const storageRoot = path.resolve(getStorageRoot());
    const fullPath = path.resolve(storageRoot, existing.video.filePath);
    if (fullPath.startsWith(storageRoot)) {
      await fsp.rm(fullPath, { force: true }).catch(() => {});
    }
    await prisma.video.delete({ where: { id: existing.video.id } }).catch(() => {});
  }

  await prisma.renderJob.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
