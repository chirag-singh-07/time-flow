import { NextResponse } from "next/server";
import { prisma } from "@timeflow/db";
import { saveMetadataSchema } from "@timeflow/shared";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const entries = await prisma.metadata.findMany({
    where: { userId: session.userId },
    include: {
      video: {
        select: { id: true, title: true, durationSeconds: true, resolution: true },
      },
    },
    orderBy: { updatedAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ entries });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = saveMetadataSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid metadata payload" },
        { status: 400 }
      );
    }

    const video = await prisma.video.findFirst({
      where: { id: parsed.data.videoId, userId: session.userId },
    });
    if (!video) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }

    const metadata = await prisma.metadata.upsert({
      where: { videoId: video.id },
      update: {
        title: parsed.data.title,
        description: parsed.data.description,
        tags: parsed.data.tags,
        hashtags: parsed.data.hashtags,
        categoryId: parsed.data.categoryId,
        playlistSuggestion: parsed.data.playlistSuggestion ?? null,
        aiGenerated: parsed.data.aiGenerated,
        modelUsed: parsed.data.modelUsed ?? null,
      },
      create: {
        userId: session.userId,
        videoId: video.id,
        title: parsed.data.title,
        description: parsed.data.description,
        tags: parsed.data.tags,
        hashtags: parsed.data.hashtags,
        categoryId: parsed.data.categoryId,
        playlistSuggestion: parsed.data.playlistSuggestion ?? null,
        aiGenerated: parsed.data.aiGenerated,
        modelUsed: parsed.data.modelUsed ?? null,
      },
    });

    return NextResponse.json({ metadata }, { status: 201 });
  } catch (error) {
    console.error("[Metadata POST Error]", error);
    return NextResponse.json({ error: "Failed to save metadata" }, { status: 500 });
  }
}
