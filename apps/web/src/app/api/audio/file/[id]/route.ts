import { NextResponse } from "next/server";
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";

function getStorageRoot(): string {
  const configured = process.env.STORAGE_ROOT || "./storage";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), "../../", configured);
}

const EXT_CONTENT_TYPE: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".aac": "audio/aac",
  ".m4a": "audio/mp4",
  ".weba": "audio/webm",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const asset = await prisma.audioAsset.findFirst({
    where: { id, OR: [{ isSystem: true }, { userId: session.userId }] },
  });
  if (!asset) {
    return NextResponse.json({ error: "Audio asset not found" }, { status: 404 });
  }

  const storageRoot = path.resolve(getStorageRoot());
  const fullPath = path.resolve(storageRoot, asset.filePath);
  if (!fullPath.startsWith(storageRoot)) {
    return NextResponse.json({ error: "Invalid asset path" }, { status: 403 });
  }

  try {
    const fileBuf = await fs.readFile(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    return new NextResponse(fileBuf, {
      status: 200,
      headers: {
        "Content-Type": EXT_CONTENT_TYPE[ext] || "application/octet-stream",
        "Content-Length": String(fileBuf.length),
      },
    });
  } catch {
    return NextResponse.json({ error: "Audio file missing on disk" }, { status: 404 });
  }
}
