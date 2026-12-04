import { NextResponse } from "next/server";
import fs from "node:fs/promises";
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
  const asset = await prisma.audioAsset.findFirst({
    where: { id, userId: session.userId, isSystem: false },
  });

  if (!asset) {
    return NextResponse.json({ error: "Audio asset not found" }, { status: 404 });
  }

  const resolved = path.resolve(getStorageRoot(), asset.filePath);
  if (resolved.startsWith(path.resolve(getStorageRoot()))) {
    await fs.rm(resolved, { force: true }).catch(() => {});
  }

  await prisma.audioAsset.delete({ where: { id: asset.id } });
  return NextResponse.json({ ok: true });
}
