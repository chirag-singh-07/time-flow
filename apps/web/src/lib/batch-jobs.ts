import { prisma } from "@timeflow/db";
import { RENDER_JOB_INCLUDE, serializeRenderJob, type RawRenderJob } from "@/lib/render-jobs";

export const BATCH_JOB_INCLUDE = {
  renderJobs: {
    include: RENDER_JOB_INCLUDE,
    orderBy: { createdAt: "asc" as const },
  },
} as const;

export function serializeBatchJob(batch: {
  id: string;
  name: string;
  status: string;
  totalItems: number;
  completedItems: number;
  failedItems: number;
  concurrency: number;
  sourceType: string;
  createdAt: Date;
  updatedAt: Date;
  renderJobs: RawRenderJob[];
}) {
  return {
    id: batch.id,
    name: batch.name,
    status: batch.status,
    totalItems: batch.totalItems,
    completedItems: batch.completedItems,
    failedItems: batch.failedItems,
    concurrency: batch.concurrency,
    sourceType: batch.sourceType,
    createdAt: batch.createdAt.toISOString(),
    updatedAt: batch.updatedAt.toISOString(),
    renderJobs: batch.renderJobs.map(serializeRenderJob),
  };
}

export async function recomputeBatchState(batchJobId: string) {
  const jobs = await prisma.renderJob.findMany({
    where: { batchJobId },
    select: { status: true },
  });

  const totalItems = jobs.length;
  const completedItems = jobs.filter((j) => j.status === "COMPLETED").length;
  const failedItems = jobs.filter((j) => j.status === "FAILED").length;
  const runningCount = jobs.filter((j) => j.status === "RUNNING").length;
  const queuedCount = jobs.filter((j) => j.status === "QUEUED" || j.status === "PENDING").length;
  const pausedCount = jobs.filter((j) => j.status === "PAUSED").length;
  const cancelledCount = jobs.filter((j) => j.status === "CANCELLED").length;

  let status: "QUEUED" | "RUNNING" | "PAUSED" | "COMPLETED" | "FAILED" | "CANCELLED" = "QUEUED";
  if (runningCount > 0) {
    status = "RUNNING";
  } else if (pausedCount > 0 && queuedCount === 0) {
    status = "PAUSED";
  } else if (queuedCount > 0) {
    status = "QUEUED";
  } else if (totalItems > 0 && completedItems === totalItems) {
    status = "COMPLETED";
  } else if (totalItems > 0 && cancelledCount === totalItems) {
    status = "CANCELLED";
  } else if (failedItems > 0) {
    status = "FAILED";
  } else if (completedItems > 0) {
    status = "COMPLETED";
  }

  await prisma.batchJob.update({
    where: { id: batchJobId },
    data: { totalItems, completedItems, failedItems, status },
  });
}
