export const RENDER_JOB_INCLUDE = {
  timerConfig: { select: { name: true, style: true, durationSeconds: true } },
  video: {
    select: {
      id: true,
      title: true,
      filePath: true,
      fileSizeBytes: true,
      codec: true,
      audioCodec: true,
      durationSeconds: true,
      workflowStatus: true,
    },
  },
} as const;

export interface RawRenderJob {
  id: string;
  timerConfigId: string;
  status: string;
  strategy: string;
  progress: number;
  currentFrame: number;
  totalFrames: number;
  fps: number;
  resolution: string;
  aspectRatio: string;
  bitrateKbps: number;
  errorMessage: string | null;
  retryCount: number;
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  timerConfig: { name: string; style: string; durationSeconds: number };
  video: {
    id: string;
    title: string;
    filePath: string;
    fileSizeBytes: bigint;
    codec: string;
    audioCodec: string | null;
    durationSeconds: number;
    workflowStatus: string;
  } | null;
}

export function serializeRenderJob(job: RawRenderJob) {
  return {
    id: job.id,
    timerConfigId: job.timerConfigId,
    timerName: job.timerConfig.name,
    timerStyle: job.timerConfig.style,
    durationSeconds:
      job.totalFrames > 0 ? Math.round(job.totalFrames / job.fps) : job.timerConfig.durationSeconds,
    status: job.status,
    strategy: job.strategy,
    progress: job.progress,
    currentFrame: job.currentFrame,
    totalFrames: job.totalFrames,
    fps: job.fps,
    resolution: job.resolution,
    aspectRatio: job.aspectRatio,
    bitrateKbps: job.bitrateKbps,
    errorMessage: job.errorMessage,
    retryCount: job.retryCount,
    createdAt: job.createdAt.toISOString(),
    startedAt: job.startedAt?.toISOString() ?? null,
    completedAt: job.completedAt?.toISOString() ?? null,
    video: job.video
      ? {
          ...job.video,
          fileSizeBytes: Number(job.video.fileSizeBytes),
        }
      : null,
  };
}
