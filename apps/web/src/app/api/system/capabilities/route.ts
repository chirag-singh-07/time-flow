import { NextResponse } from "next/server";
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

  return NextResponse.json({
    ...videoCaps,
    redisConnected,
    queueMode: redisConnected ? "bullmq" : "db-queue",
  });
}
