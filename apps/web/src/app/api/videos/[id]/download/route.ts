import { NextResponse } from "next/server";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";
import { getStorageRoot } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const video = await prisma.video.findFirst({
    where: { id, userId: session.userId },
  });
  if (!video) {
    return NextResponse.json({ error: "Video not found" }, { status: 404 });
  }

  const storageRoot = path.resolve(getStorageRoot());
  const fullPath = path.resolve(storageRoot, video.filePath);
  if (!fullPath.startsWith(storageRoot)) {
    return NextResponse.json({ error: "Invalid file path" }, { status: 403 });
  }

  let stat: fs.Stats;
  try {
    stat = await fsp.stat(fullPath);
  } catch {
    return NextResponse.json({ error: "Rendered MP4 not found on disk" }, { status: 404 });
  }

  const url = new URL(request.url);
  const asAttachment = url.searchParams.get("download") === "1";
  const safeFilename =
    `${video.title.replace(/[^a-zA-Z0-9-_]+/g, "_").slice(0, 60) || "timer"}.mp4`;

  const rangeHeader = request.headers.get("range");
  const baseHeaders: Record<string, string> = {
    "Content-Type": "video/mp4",
    "Accept-Ranges": "bytes",
  };
  if (asAttachment) {
    baseHeaders["Content-Disposition"] = `attachment; filename="${safeFilename}"`;
  }

  if (rangeHeader) {
    const match = rangeHeader.match(/bytes=(\d+)-(\d*)/);
    if (match?.[1]) {
      const start = Number(match[1]);
      const end = match[2] ? Math.min(stat.size - 1, Number(match[2])) : stat.size - 1;
      if (start >= stat.size || start > end) {
        return new NextResponse(null, {
          status: 416,
          headers: { "Content-Range": `bytes */${stat.size}` },
        });
      }
      const chunkSize = end - start + 1;
      const nodeStream = fs.createReadStream(fullPath, { start, end });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;
      return new NextResponse(webStream, {
        status: 206,
        headers: {
          ...baseHeaders,
          "Content-Range": `bytes ${start}-${end}/${stat.size}`,
          "Content-Length": String(chunkSize),
        },
      });
    }
  }

  const nodeStream = fs.createReadStream(fullPath);
  const webStream = Readable.toWeb(nodeStream) as ReadableStream;
  return new NextResponse(webStream, {
    status: 200,
    headers: {
      ...baseHeaders,
      "Content-Length": String(stat.size),
    },
  });
}
