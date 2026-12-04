import path from "node:path";
import os from "node:os";
import { prisma } from "@timeflow/db";
import { renderTimerVideo } from "@timeflow/renderer";
import {
  DEFAULT_TIMER_CUSTOMIZATION,
  computeTotalFrames,
  type AspectRatio,
  type AudioSettings,
  type RenderStrategy,
  type ResolutionPreset,
  type TimerCustomization,
  type TimerStyle,
} from "@timeflow/shared";
import { getWorkerStorageRoot } from "./env.js";

export interface RenderJobPayload {
  renderJobId: string;
  requestedStrategy?: RenderStrategy;
  durationOverrideSeconds?: number;
  titleOverride?: string;
}

async function withDbRetry<T>(fn: () => Promise<T>, retries = 3): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < retries; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 800 * (i + 1)));
    }
  }
  throw lastErr;
}

async function syncBatchJobStats(batchJobId: string | null) {
  if (!batchJobId) return;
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
  if (runningCount > 0) status = "RUNNING";
  else if (pausedCount > 0 && queuedCount === 0) status = "PAUSED";
  else if (queuedCount > 0) status = "QUEUED";
  else if (totalItems > 0 && completedItems === totalItems) status = "COMPLETED";
  else if (totalItems > 0 && cancelledCount === totalItems) status = "CANCELLED";
  else if (failedItems > 0) status = "FAILED";
  else if (completedItems > 0) status = "COMPLETED";

  await prisma.batchJob.update({
    where: { id: batchJobId },
    data: { totalItems, completedItems, failedItems, status },
  });
}

export async function processRenderJob(
  payload: RenderJobPayload,
  onEvent?: (event: Record<string, unknown>) => void
): Promise<void> {
  const { renderJobId } = payload;
  const workerId = `${os.hostname()}-${process.pid}`;

  const job = await withDbRetry(() =>
    prisma.renderJob.findUnique({
      where: { id: renderJobId },
      include: { timerConfig: true, batchJob: { select: { id: true, status: true } } },
    })
  );

  if (!job) {
    throw new Error(`RenderJob ${renderJobId} not found`);
  }

  if (job.status === "CANCELLED" || job.status === "PAUSED" || job.batchJob?.status === "PAUSED") {
    return;
  }

  const durationSeconds =
    payload.durationOverrideSeconds ??
    (job.totalFrames > 0 ? Math.round(job.totalFrames / job.fps) : job.timerConfig.durationSeconds);
  const totalFrames = computeTotalFrames(durationSeconds, job.fps);
  const title = payload.titleOverride || job.timerConfig.name;

  await withDbRetry(() =>
    prisma.renderJob.update({
      where: { id: renderJobId },
      data: {
        status: "RUNNING",
        workerId,
        totalFrames,
        startedAt: new Date(),
        errorMessage: null,
      },
    })
  );
  await syncBatchJobStats(job.batchJobId).catch(() => {});

  onEvent?.({ jobId: renderJobId, status: "RUNNING", progress: 0, currentFrame: 0 });

  const abortController = new AbortController();
  const cancelPoll = setInterval(async () => {
    try {
      const latest = await prisma.renderJob.findUnique({
        where: { id: renderJobId },
        select: { status: true },
      });
      if (latest?.status === "CANCELLED") {
        abortController.abort();
      }
    } catch {
      // ignore transient poll error
    }
  }, 1500);

  const storageRoot = getWorkerStorageRoot();
  const audioSettings = job.timerConfig.audioSettings as unknown as AudioSettings;
  let customAudioAbsPath: string | null = null;

  if (audioSettings?.mode === "CUSTOM" && audioSettings.assetId) {
    const asset = await prisma.audioAsset.findUnique({
      where: { id: audioSettings.assetId },
    });
    if (asset) {
      customAudioAbsPath = path.resolve(storageRoot, asset.filePath);
    }
  }

  let lastProgressPct = -1;
  let lastWriteMs = 0;

  try {
    const customization: TimerCustomization = {
      ...DEFAULT_TIMER_CUSTOMIZATION,
      ...(job.timerConfig.customization as unknown as Partial<TimerCustomization>),
    };

    const result = await renderTimerVideo({
      jobId: job.id,
      userId: job.userId,
      title,
      durationSeconds,
      style: job.timerConfig.style as TimerStyle,
      resolution: job.resolution as ResolutionPreset,
      aspectRatio: job.aspectRatio as AspectRatio,
      fps: job.fps,
      bitrateKbps: job.bitrateKbps,
      strategy:
        payload.requestedStrategy ??
        (job.strategy === "FFMPEG_FAST_PATH" || job.strategy === "REMOTION"
          ? job.strategy
          : "AUTO"),
      customization,
      audioSettings: audioSettings ?? {
        mode: "NONE",
        volume: 0.7,
        fadeInSeconds: 1,
        fadeOutSeconds: 2,
        bellAtEnd: true,
      },
      storageRoot,
      customAudioAbsPath,
      signal: abortController.signal,
      onStrategyResolved: async (resolved) => {
        await prisma.renderJob
          .update({
            where: { id: renderJobId },
            data: { strategy: resolved },
          })
          .catch(() => {});
      },
      onProgress: async (progressPct, currentFrame) => {
        const now = Date.now();
        if (progressPct - lastProgressPct >= 2 || now - lastWriteMs >= 1500 || progressPct >= 100) {
          lastProgressPct = progressPct;
          lastWriteMs = now;
          onEvent?.({
            jobId: renderJobId,
            status: "RUNNING",
            progress: progressPct,
            currentFrame,
            totalFrames,
          });
          await prisma.renderJob
            .update({
              where: { id: renderJobId },
              data: { progress: progressPct, currentFrame },
            })
            .catch(() => {});
        }
      },
    });

    await withDbRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.video.upsert({
          where: { renderJobId: job.id },
          update: {
            title,
            durationSeconds,
            resolution: job.resolution,
            aspectRatio: job.aspectRatio,
            fps: job.fps,
            filePath: result.relativeFilePath,
            fileSizeBytes: BigInt(result.metadata.fileSizeBytes),
            codec: result.metadata.codec,
            audioCodec: result.metadata.audioCodec,
            workflowStatus: "RENDERED",
          },
          create: {
            userId: job.userId,
            renderJobId: job.id,
            timerConfigId: job.timerConfigId,
            title,
            durationSeconds,
            resolution: job.resolution,
            aspectRatio: job.aspectRatio,
            fps: job.fps,
            filePath: result.relativeFilePath,
            fileSizeBytes: BigInt(result.metadata.fileSizeBytes),
            codec: result.metadata.codec,
            audioCodec: result.metadata.audioCodec,
            workflowStatus: "RENDERED",
          },
        });

        await tx.renderJob.update({
          where: { id: job.id },
          data: {
            status: "COMPLETED",
            strategy: result.strategyUsed,
            progress: 100,
            currentFrame: totalFrames,
            completedAt: new Date(),
          },
        });
      })
    );

    onEvent?.({
      jobId: renderJobId,
      status: "COMPLETED",
      progress: 100,
      currentFrame: totalFrames,
      totalFrames,
    });
    await syncBatchJobStats(job.batchJobId).catch(() => {});
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown render failure";
    const isCancelled = message === "RENDER_CANCELLED" || abortController.signal.aborted;

    await prisma.renderJob.update({
      where: { id: job.id },
      data: {
        status: isCancelled ? "CANCELLED" : "FAILED",
        errorMessage: isCancelled ? "Cancelled by user" : message.slice(0, 1000),
      },
    });
    await syncBatchJobStats(job.batchJobId).catch(() => {});

    onEvent?.({
      jobId: renderJobId,
      status: isCancelled ? "CANCELLED" : "FAILED",
      errorMessage: message,
    });

    if (!isCancelled) {
      throw err;
    }
  } finally {
    clearInterval(cancelPoll);
  }
}
