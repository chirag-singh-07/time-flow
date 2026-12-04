import { NextResponse } from "next/server";
import fsp from "node:fs/promises";
import path from "node:path";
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
  const thumb = await prisma.thumbnail.findFirst({
    where: { id, userId: session.userId },
  });
  if (!thumb) {
    return NextResponse.json({ error: "Thumbnail not found" }, { status: 404 });
  }

  const storageRoot = path.resolve(getStorageRoot());
  const fullPath = path.resolve(storageRoot, thumb.filePath);
  if (!fullPath.startsWith(storageRoot)) {
    return NextResponse.json({ error: "Invalid path" }, { status: 403 });
  }

  try {
    const buf = await fsp.readFile(fullPath);
    const asDownload = new URL(request.url).searchParams.get("download") === "1";
    const headers: Record<string, string> = {
      "Content-Type": "image/png",
      "Content-Length": String(buf.length),
      "Cache-Control": "private, max-age=3600",
    };
    if (asDownload) {
      headers["Content-Disposition"] = `attachment; filename="thumbnail-${thumb.id}.png"`;
    }
    return new NextResponse(buf, { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "Thumbnail file missing on disk" }, { status: 404 });
  }
}
