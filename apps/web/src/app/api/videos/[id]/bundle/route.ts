import { NextResponse } from "next/server";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { PassThrough, Readable } from "node:stream";
import archiver from "archiver";
import { prisma } from "@timeflow/db";
import { buildRuleBasedMetadataSuggestions, formatCountdown } from "@timeflow/shared";
import { getSession } from "@/lib/auth";
import { getStorageRoot } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const video = await prisma.video.findFirst({
    where: { id, userId: session.userId },
    include: {
      timerConfig: { select: { style: true } },
      thumbnails: { orderBy: { createdAt: "desc" }, take: 1 },
      metadata: true,
    },
  });

  if (!video) {
    return NextResponse.json({ error: "Video not found" }, { status: 404 });
  }

  const storageRoot = path.resolve(getStorageRoot());
  const videoAbsPath = path.resolve(storageRoot, video.filePath);
  if (!videoAbsPath.startsWith(storageRoot) || !fs.existsSync(videoAbsPath)) {
    return NextResponse.json({ error: "Rendered MP4 not found on disk" }, { status: 404 });
  }

  const slug =
    video.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "timer-video";

  const fallbackMeta = buildRuleBasedMetadataSuggestions({
    durationSeconds: video.durationSeconds,
    style: video.timerConfig?.style ?? "DIGITAL",
    resolution: video.resolution,
  });

  const metadataPayload = {
    videoId: video.id,
    title: video.metadata?.title ?? video.title ?? fallbackMeta.title,
    description: video.metadata?.description ?? fallbackMeta.description,
    tags: video.metadata?.tags?.length ? video.metadata.tags : fallbackMeta.tags,
    hashtags: video.metadata?.hashtags?.length
      ? video.metadata.hashtags
      : fallbackMeta.hashtags,
    categoryId: video.metadata?.categoryId ?? fallbackMeta.categoryId,
    playlistSuggestion:
      video.metadata?.playlistSuggestion ?? fallbackMeta.playlistSuggestion,
    aiGenerated: video.metadata?.aiGenerated ?? false,
    modelUsed: video.metadata?.modelUsed ?? "default-fallback",
    videoSpecs: {
      durationSeconds: video.durationSeconds,
      durationFormatted: formatCountdown(video.durationSeconds).formatted,
      resolution: video.resolution,
      aspectRatio: video.aspectRatio,
      fps: video.fps,
      codec: video.codec,
      audioCodec: video.audioCodec,
    },
  };

  const metadataText = [
    `TITLE:`,
    metadataPayload.title,
    ``,
    `DESCRIPTION:`,
    metadataPayload.description,
    ``,
    `HASHTAGS:`,
    metadataPayload.hashtags.join(" "),
    ``,
    `TAGS (comma-separated):`,
    metadataPayload.tags.join(", "),
    ``,
    `CATEGORY ID: ${metadataPayload.categoryId}`,
    `PLAYLIST SUGGESTION: ${metadataPayload.playlistSuggestion}`,
    `MODEL USED: ${metadataPayload.modelUsed}`,
    ``,
    `SPECS: ${metadataPayload.videoSpecs.durationFormatted} | ${video.resolution} (${video.aspectRatio}) @ ${video.fps} FPS`,
    ``,
  ].join("\n");

  const passThrough = new PassThrough();
  const archive = archiver("zip", { store: true });

  archive.on("error", (err) => {
    passThrough.destroy(err);
  });

  archive.pipe(passThrough);

  archive.file(videoAbsPath, { name: `${slug}.mp4` });

  const latestThumb = video.thumbnails[0];
  if (latestThumb) {
    const thumbAbsPath = path.resolve(storageRoot, latestThumb.filePath);
    if (thumbAbsPath.startsWith(storageRoot)) {
      const exists = await fsp
        .access(thumbAbsPath)
        .then(() => true)
        .catch(() => false);
      if (exists) {
        archive.file(thumbAbsPath, { name: `${slug}-thumbnail.png` });
      }
    }
  }

  archive.append(JSON.stringify(metadataPayload, null, 2), {
    name: `${slug}-metadata.json`,
  });
  archive.append(metadataText, {
    name: `${slug}-metadata.txt`,
  });

  void archive.finalize();

  const webStream = Readable.toWeb(passThrough) as ReadableStream;
  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${slug}-bundle.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
