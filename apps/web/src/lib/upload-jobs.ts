export const UPLOAD_JOB_INCLUDE = {
  video: {
    select: {
      id: true,
      title: true,
      durationSeconds: true,
      resolution: true,
      fileSizeBytes: true,
      workflowStatus: true,
    },
  },
  channel: {
    select: {
      id: true,
      channelId: true,
      channelTitle: true,
      isVerifiedProject: true,
    },
  },
} as const;

export function serializeUploadJob(job: {
  id: string;
  videoId: string;
  channelId: string;
  status: string;
  progress: number;
  bytesUploaded: bigint;
  totalBytes: bigint;
  youtubeVideoId: string | null;
  youtubeUrl: string | null;
  visibility: string;
  errorMessage: string | null;
  retryCount: number;
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  video: {
    id: string;
    title: string;
    durationSeconds: number;
    resolution: string;
    fileSizeBytes: bigint;
    workflowStatus: string;
  };
  channel: {
    id: string;
    channelId: string;
    channelTitle: string;
    isVerifiedProject: boolean;
  };
}) {
  return {
    id: job.id,
    videoId: job.videoId,
    channelId: job.channelId,
    status: job.status,
    progress: job.progress,
    bytesUploaded: Number(job.bytesUploaded),
    totalBytes: Number(job.totalBytes),
    youtubeVideoId: job.youtubeVideoId,
    youtubeUrl: job.youtubeUrl,
    visibility: job.visibility,
    errorMessage: job.errorMessage,
    retryCount: job.retryCount,
    startedAt: job.startedAt?.toISOString() ?? null,
    completedAt: job.completedAt?.toISOString() ?? null,
    createdAt: job.createdAt.toISOString(),
    video: {
      ...job.video,
      fileSizeBytes: Number(job.video.fileSizeBytes),
    },
    channel: job.channel,
  };
}
