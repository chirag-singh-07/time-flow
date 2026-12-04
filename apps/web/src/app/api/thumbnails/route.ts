import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { prisma } from "@timeflow/db";
import { generateThumbnailSchema } from "@timeflow/shared";
import { getSession } from "@/lib/auth";
import { getStorageRoot } from "@/lib/storage";
import { renderThumbnailPng } from "@/lib/thumbnail-generator";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const thumbnails = await prisma.thumbnail.findMany({
    where: { userId: session.userId },
    include: {
      video: {
        select: { id: true, title: true, durationSeconds: true, resolution: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ thumbnails });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = generateThumbnailSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid thumbnail payload" },
        { status: 400 }
      );
    }

    const video = await prisma.video.findFirst({
      where: { id: parsed.data.videoId, userId: session.userId },
    });
    if (!video) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    await prisma.video.update({
      where: { id: video.id },
      data: { workflowStatus: "THUMBNAIL_PROCESSING" },
    });

    const fileId = randomUUID();
    const relativePath = path.join("thumbnails", session.userId, `${fileId}.png`);
    const absolutePath = path.resolve(getStorageRoot(), relativePath);

    await renderThumbnailPng({
      outputPath: absolutePath,
      templateName: parsed.data.templateName,
      titleText: parsed.data.titleText,
      subtitleText: parsed.data.subtitleText,
      styleConfig: parsed.data.styleConfig,
    });

    const thumbnail = await prisma.$transaction(async (tx) => {
      const created = await tx.thumbnail.create({
        data: {
          userId: session.userId,
          videoId: video.id,
          templateName: parsed.data.templateName,
          titleText: parsed.data.titleText,
          subtitleText: parsed.data.subtitleText || null,
          styleConfig: parsed.data.styleConfig,
          filePath: relativePath,
          width: 1280,
          height: 720,
        },
        include: {
          video: {
            select: { id: true, title: true, durationSeconds: true, resolution: true },
          },
        },
      });

      await tx.video.update({
        where: { id: video.id },
        data: { workflowStatus: "RENDERED" },
      });

      return created;
    });

    return NextResponse.json({ thumbnail }, { status: 201 });
  } catch (error) {
    console.error("[Thumbnails POST Error]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to generate thumbnail",
      },
      { status: 500 }
    );
  }
}
