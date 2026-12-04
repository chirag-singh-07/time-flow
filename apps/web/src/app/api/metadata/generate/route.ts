import { NextResponse } from "next/server";
import path from "node:path";
import { prisma } from "@timeflow/db";
import { generateMetadataRequestSchema } from "@timeflow/shared";
import { getSession } from "@/lib/auth";
import { generateVideoMetadata } from "@/lib/ai-metadata";
import { getStorageRoot } from "@/lib/storage";

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = generateMetadataRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid generation request" },
        { status: 400 }
      );
    }

    const video = await prisma.video.findFirst({
      where: { id: parsed.data.videoId, userId: session.userId },
      include: {
        timerConfig: { select: { style: true } },
        thumbnails: { orderBy: { createdAt: "desc" }, take: 1, select: { filePath: true } },
      },
    });
    if (!video) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    const latestThumb = video.thumbnails[0]?.filePath;
    const thumbnailAbsPath = latestThumb
      ? path.resolve(getStorageRoot(), latestThumb)
      : null;

    const result = await generateVideoMetadata({
      userId: session.userId,
      durationSeconds: video.durationSeconds,
      style: video.timerConfig?.style ?? "DIGITAL",
      resolution: video.resolution,
      themeHint: parsed.data.themeHint,
      thumbnailAbsPath,
      useAi: parsed.data.useAi,
      provider: parsed.data.provider,
    });

    return NextResponse.json({ suggestions: result });
  } catch (error) {
    console.error("[Metadata Generate Error]", error);
    return NextResponse.json({ error: "Failed to generate metadata" }, { status: 500 });
  }
}
