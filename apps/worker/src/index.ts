import { loadWorkspaceEnv } from "./env.js";
loadWorkspaceEnv();

import { Redis } from "ioredis";
import { Worker } from "bullmq";
import { prisma } from "@timeflow/db";
import { processRenderJob, type RenderJobPayload } from "./render-processor.js";

const REDIS_URL = process.env.REDIS_URL || "redis://localhost:6379";
const CONCURRENCY = Math.max(1, Number(process.env.RENDER_CONCURRENCY || 2));
const RENDER_EVENTS_CHANNEL = "timeflow:render-events";

async function canConnectRedis(url: string): Promise<boolean> {
  const client = new Redis(url, {
    maxRetriesPerRequest: 1,
    connectTimeout: 1500,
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

async function startBullMqWorker() {
  const connection = new Redis(REDIS_URL, { maxRetriesPerRequest: null });
  const pub = new Redis(REDIS_URL, { maxRetriesPerRequest: null });

  const worker = new Worker<RenderJobPayload>(
    "video-render",
    async (job) => {
      await processRenderJob(job.data, (evt) => {
        void pub.publish(RENDER_EVENTS_CHANNEL, JSON.stringify(evt)).catch(() => {});
      });
    },
    {
      connection,
      concurrency: CONCURRENCY,
      lockDuration: 120_000,
    }
  );

  worker.on("ready", () => {
    console.log(
      `[TimeFlow Worker] BullMQ connected to Redis (${REDIS_URL}), concurrency=${CONCURRENCY}`
    );
  });

  worker.on("failed", (job, err) => {
    console.error(`[TimeFlow Worker] Job ${job?.id} failed:`, err.message);
  });

  const shutdown = async () => {
    console.log("[TimeFlow Worker] Shutting down BullMQ worker gracefully...");
    await worker.close();
    connection.disconnect();
    pub.disconnect();
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

async function startDbFallbackWorker() {
  console.log(
    `[TimeFlow Worker] Redis not reachable at ${REDIS_URL}. Starting PostgreSQL queue fallback (concurrency=${CONCURRENCY}).`
  );

  let shuttingDown = false;
  let polling = false;
  const active = new Set<Promise<void>>();

  async function pollOnce() {
    if (shuttingDown || polling || active.size >= CONCURRENCY) return;
    polling = true;

    try {
      const slots = CONCURRENCY - active.size;
      const queuedJobs = await prisma.renderJob.findMany({
        where: {
          status: "QUEUED",
          OR: [{ batchJobId: null }, { batchJob: { status: { not: "PAUSED" } } }],
        },
        orderBy: { createdAt: "asc" },
        take: slots * 2,
        select: {
          id: true,
          batchJobId: true,
          batchJob: { select: { concurrency: true } },
        },
      });

      for (const job of queuedJobs) {
        if (active.size >= CONCURRENCY) break;

        if (job.batchJobId && job.batchJob) {
          const batchRunning = await prisma.renderJob.count({
            where: { batchJobId: job.batchJobId, status: "RUNNING" },
          });
          if (batchRunning >= job.batchJob.concurrency) {
            continue;
          }
        }

        // Atomically claim the job
        const claimed = await prisma.renderJob.updateMany({
          where: { id: job.id, status: "QUEUED" },
          data: { status: "RUNNING", startedAt: new Date() },
        });
        if (claimed.count === 0) continue;

        const task = processRenderJob({ renderJobId: job.id })
          .catch((err) => {
            console.error(`[TimeFlow Worker] RenderJob ${job.id} error:`, err.message);
          })
          .finally(() => {
            active.delete(task);
          });
        active.add(task);
      }
    } finally {
      polling = false;
    }
  }

  const timer = setInterval(() => {
    void pollOnce().catch((err) => console.error("[TimeFlow Worker] Poll error:", err));
  }, 3000);

  void pollOnce();

  const shutdown = async () => {
    shuttingDown = true;
    clearInterval(timer);
    console.log("[TimeFlow Worker] Waiting for active render jobs before shutdown...");
    await Promise.allSettled(Array.from(active));
    await prisma.$disconnect();
    process.exit(0);
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

async function main() {
  const redisUp = await canConnectRedis(REDIS_URL);
  if (redisUp) {
    await startBullMqWorker();
  } else {
    await startDbFallbackWorker();
  }
}

main().catch((err) => {
  console.error("[TimeFlow Worker] Fatal startup error:", err);
  process.exit(1);
});
