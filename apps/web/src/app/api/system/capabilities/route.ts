import { NextResponse } from "next/server";
import os from "node:os";
import { probeVideoCapabilities } from "@timeflow/renderer/ffmpeg";
import { getSession } from "@/lib/auth";
import { getStorageRoot } from "@/lib/storage";
import { isRedisReachable } from "@/lib/queue";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [videoCaps, redisConnected] = await Promise.all([
    probeVideoCapabilities(getStorageRoot()),
    isRedisReachable(),
  ]);

  const cpuCores = os.cpus().length || 2;
  const totalRamBytes = os.totalmem();
  const freeRamBytes = os.freemem();
  const recommendedConcurrency = Math.max(
    1,
    Math.min(4, Math.floor(cpuCores / 2), Math.floor(freeRamBytes / (1024 * 1024 * 1024)))
  );

  return NextResponse.json({
    ...videoCaps,
    cpuCores,
    totalRamBytes,
    freeRamBytes,
    recommendedConcurrency,
    redisConnected,
    queueMode: redisConnected ? "bullmq" : "db-queue",
  });
}
