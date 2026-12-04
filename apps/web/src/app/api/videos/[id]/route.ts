import { NextResponse } from "next/server";
import fsp from "node:fs/promises";
import path from "node:path";
import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";
import { getStorageRoot } from "@/lib/storage";

export async function DELETE(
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
    include: { thumbnails: true },
  });
  if (!video) {
    return NextResponse.json({ error: "Video not found" }, { status: 404 });
  }

  const storageRoot = path.resolve(getStorageRoot());
  const removeIfInside = async (rel: string) => {
    const full = path.resolve(storageRoot, rel);
    if (full.startsWith(storageRoot)) {
      await fsp.rm(full, { force: true }).catch(() => {});
    }
  };

  if (video.filePath) {
    await removeIfInside(video.filePath);
  }
  for (const thumb of video.thumbnails) {
    await removeIfInside(thumb.filePath);
  }

  await prisma.video.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
