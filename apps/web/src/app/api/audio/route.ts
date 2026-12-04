import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";

const MAX_AUDIO_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_AUDIO_MIME = new Map<string, string>([
  ["audio/mpeg", ".mp3"],
  ["audio/mp3", ".mp3"],
  ["audio/wav", ".wav"],
  ["audio/x-wav", ".wav"],
  ["audio/ogg", ".ogg"],
  ["audio/aac", ".aac"],
  ["audio/mp4", ".m4a"],
  ["audio/webm", ".weba"],
]);

function getStorageRoot(): string {
  const configured = process.env.STORAGE_ROOT || "./storage";
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(process.cwd(), "../../", configured);
}

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const assets = await prisma.audioAsset.findMany({
    where: { OR: [{ isSystem: true }, { userId: session.userId }] },
    orderBy: [{ isSystem: "desc" }, { createdAt: "desc" }],
  });

  return NextResponse.json({ assets });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");
    const customName = formData.get("name");

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Audio file is required" }, { status: 400 });
    }

    if (file.size <= 0 || file.size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { error: "Audio file must be between 1 byte and 25 MB" },
        { status: 400 }
      );
    }

    const ext = ALLOWED_AUDIO_MIME.get(file.type);
    if (!ext) {
      return NextResponse.json(
        { error: `Unsupported audio format (${file.type || "unknown"}). Use MP3, WAV, OGG, AAC, or M4A.` },
        { status: 400 }
      );
    }

    const userDir = path.join(getStorageRoot(), "audio", session.userId);
    await fs.mkdir(userDir, { recursive: true });

    const safeFilename = `${randomUUID()}${ext}`;
    const absoluteFilePath = path.join(userDir, safeFilename);
    const relativePath = path.join("audio", session.userId, safeFilename);

    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(absoluteFilePath, buffer);

    const asset = await prisma.audioAsset.create({
      data: {
        userId: session.userId,
        name:
          typeof customName === "string" && customName.trim().length > 0
            ? customName.trim().slice(0, 100)
            : file.name.slice(0, 100),
        category: "CUSTOM",
        filePath: relativePath,
        fileSizeBytes: file.size,
        licenseInfo: "User Uploaded",
        isSystem: false,
      },
    });

    return NextResponse.json({ asset }, { status: 201 });
  } catch (error) {
    console.error("[Audio Upload Error]", error);
    return NextResponse.json({ error: "Failed to upload audio asset" }, { status: 500 });
  }
}
