import { Queue } from "bullmq";
import { Redis } from "ioredis";

const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";

export async function isRedisReachable(): Promise<boolean> {
  const client = new Redis(REDIS_URL, {
    maxRetriesPerRequest: 1,
    connectTimeout: 1000,
    lazyConnect: true,
    retryStrategy: () => null,
  });
  client.on("error", () => {});
  try {
    await client.connect();
    await client.ping();
    return true;
  } catch {
    return false;
  } finally {
    client.disconnect();
  }
}

export async function enqueueVideoRenderJob(payload: {
  renderJobId: string;
  requestedStrategy?: "AUTO" | "FFMPEG_FAST_PATH" | "REMOTION";
  durationOverrideSeconds?: number;
  titleOverride?: string;
  priority?: number;
}): Promise<"bullmq" | "db-queue"> {
  const redisUp = await isRedisReachable();
  if (!redisUp) {
    return "db-queue";
  }

  const connection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });
  const queue = new Queue("video-render", { connection });

  try {
    await queue.add("render-mp4", payload, {
      jobId: payload.renderJobId,
      priority: payload.priority ?? 5,
      attempts: 3,
      backoff: { type: "exponential", delay: 3000 },
      removeOnComplete: 50,
      removeOnFail: 100,
    });
    return "bullmq";
  } finally {
    await queue.close();
    connection.disconnect();
  }
}

export async function enqueueYouTubeUploadJob(payload: {
  uploadJobId: string;
}): Promise<"bullmq" | "db-queue"> {
  const redisUp = await isRedisReachable();
  if (!redisUp) {
    return "db-queue";
  }

  const connection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });
  const queue = new Queue("youtube-upload", { connection });

  try {
    await queue.add("upload-youtube", payload, {
      jobId: payload.uploadJobId,
      attempts: 3,
      backoff: { type: "exponential", delay: 5000 },
      removeOnComplete: 50,
      removeOnFail: 100,
    });
    return "bullmq";
  } finally {
    await queue.close();
    connection.disconnect();
  }
}
