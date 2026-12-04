import { prisma } from "@timeflow/db";

export interface DashboardMetrics {
  totals: {
    generatedVideos: number;
    uploadedVideos: number;
    scheduledVideos: number;
    publishedVideos: number;
    failedJobs: number;
    storageBytes: number;
    savedTimerConfigs: number;
  };
  youtubeChannels: Array<{
    id: string;
    channelId: string;
    channelTitle: string;
    status: string;
    isVerifiedProject: boolean;
    quotaUsedToday: number;
  }>;
  activeRenderJobs: Array<{
    id: string;
    status: string;
    progress: number;
    resolution: string;
    fps: number;
    timerName: string;
    createdAt: string;
  }>;
  upcomingScheduled: Array<{
    id: string;
    videoTitle: string;
    channelTitle: string;
    scheduledAt: string;
    timezone: string;
    visibility: string;
    status: string;
  }>;
  recentActivity: Array<{
    id: string;
    title: string;
    workflowStatus: string;
    durationSeconds: number;
    resolution: string;
    createdAt: string;
  }>;
  charts: {
    videosOverTime: Array<{ date: string; count: number }>;
    uploadActivity: Array<{ date: string; count: number }>;
    publishingSchedule: Array<{ date: string; count: number }>;
    productionStatus: Array<{ status: string; count: number }>;
  };
}

function buildLast7DaysBuckets(): Map<string, number> {
  const map = new Map<string, number>();
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setUTCDate(now.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    map.set(key, 0);
  }
  return map;
}

export async function getDashboardData(userId: string): Promise<DashboardMetrics> {
  const [
    generatedVideos,
    uploadedVideos,
    scheduledVideos,
    publishedVideos,
    failedJobs,
    savedTimerConfigs,
    storageAgg,
    youtubeChannels,
    activeRenderJobs,
    upcomingScheduled,
    recentVideos,
    statusGroups,
    recentUploads,
  ] = await Promise.all([
    prisma.video.count({ where: { userId } }),
    prisma.video.count({
      where: { userId, workflowStatus: { in: ["UPLOADED", "SCHEDULED", "PUBLISHED"] } },
    }),
    prisma.scheduledPublication.count({
      where: { userId, status: { in: ["PENDING", "QUEUED"] } },
    }),
    prisma.video.count({ where: { userId, workflowStatus: "PUBLISHED" } }),
    prisma.renderJob.count({ where: { userId, status: "FAILED" } }),
    prisma.timerConfiguration.count({ where: { userId } }),
    prisma.video.aggregate({
      where: { userId },
      _sum: { fileSizeBytes: true },
    }),
    prisma.youTubeChannel.findMany({
      where: { userId },
      select: {
        id: true,
        channelId: true,
        channelTitle: true,
        status: true,
        isVerifiedProject: true,
        quotaUsedToday: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.renderJob.findMany({
      where: { userId, status: { in: ["PENDING", "QUEUED", "RUNNING", "PAUSED"] } },
      include: { timerConfig: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 6,
    }),
    prisma.scheduledPublication.findMany({
      where: { userId, status: { in: ["PENDING", "QUEUED"] } },
      include: {
        video: { select: { title: true } },
        channel: { select: { channelTitle: true } },
      },
      orderBy: { scheduledAt: "asc" },
      take: 8,
    }),
    prisma.video.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.video.groupBy({
      by: ["workflowStatus"],
      where: { userId },
      _count: { _all: true },
    }),
    prisma.uploadJob.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { createdAt: true },
    }),
  ]);

  const videosBucket = buildLast7DaysBuckets();
  for (const v of recentVideos) {
    const key = v.createdAt.toISOString().slice(0, 10);
    if (videosBucket.has(key)) {
      videosBucket.set(key, (videosBucket.get(key) ?? 0) + 1);
    }
  }

  const uploadsBucket = buildLast7DaysBuckets();
  for (const u of recentUploads) {
    const key = u.createdAt.toISOString().slice(0, 10);
    if (uploadsBucket.has(key)) {
      uploadsBucket.set(key, (uploadsBucket.get(key) ?? 0) + 1);
    }
  }

  const scheduleBucket = new Map<string, number>();
  const now = new Date();
  for (let i = 0; i < 7; i++) {
    const d = new Date(now);
    d.setUTCDate(now.getUTCDate() + i);
    scheduleBucket.set(d.toISOString().slice(0, 10), 0);
  }
  for (const s of upcomingScheduled) {
    const key = s.scheduledAt.toISOString().slice(0, 10);
    if (scheduleBucket.has(key)) {
      scheduleBucket.set(key, (scheduleBucket.get(key) ?? 0) + 1);
    }
  }

  return {
    totals: {
      generatedVideos,
      uploadedVideos,
      scheduledVideos,
      publishedVideos,
      failedJobs,
      storageBytes: Number(storageAgg._sum.fileSizeBytes ?? 0n),
      savedTimerConfigs,
    },
    youtubeChannels,
    activeRenderJobs: activeRenderJobs.map((j) => ({
      id: j.id,
      status: j.status,
      progress: j.progress,
      resolution: j.resolution,
      fps: j.fps,
      timerName: j.timerConfig.name,
      createdAt: j.createdAt.toISOString(),
    })),
    upcomingScheduled: upcomingScheduled.map((s) => ({
      id: s.id,
      videoTitle: s.video.title,
      channelTitle: s.channel.channelTitle,
      scheduledAt: s.scheduledAt.toISOString(),
      timezone: s.timezone,
      visibility: s.visibility,
      status: s.status,
    })),
    recentActivity: recentVideos.slice(0, 8).map((v) => ({
      id: v.id,
      title: v.title,
      workflowStatus: v.workflowStatus,
      durationSeconds: v.durationSeconds,
      resolution: v.resolution,
      createdAt: v.createdAt.toISOString(),
    })),
    charts: {
      videosOverTime: Array.from(videosBucket.entries()).map(([date, count]) => ({
        date,
        count,
      })),
      uploadActivity: Array.from(uploadsBucket.entries()).map(([date, count]) => ({
        date,
        count,
      })),
      publishingSchedule: Array.from(scheduleBucket.entries()).map(([date, count]) => ({
        date,
        count,
      })),
      productionStatus: statusGroups.map((g) => ({
        status: g.workflowStatus,
        count: g._count._all,
      })),
    },
  };
}
