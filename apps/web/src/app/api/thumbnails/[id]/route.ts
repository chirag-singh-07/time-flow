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
  const thumb = await prisma.thumbnail.findFirst({
    where: { id, userId: session.userId },
  });
  if (!thumb) {
    return NextResponse.json({ error: "Thumbnail not found" }, { status: 404 });
  }

  const storageRoot = path.resolve(getStorageRoot());
  const fullPath = path.resolve(storageRoot, thumb.filePath);
  if (fullPath.startsWith(storageRoot)) {
    await fsp.rm(fullPath, { force: true }).catch(() => {});
  }

  await prisma.thumbnail.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
