import { NextResponse } from "next/server";
import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const videos = await prisma.video.findMany({
    where: { userId: session.userId },
    include: {
      thumbnails: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true, titleText: true, templateName: true },
      },
      metadata: true,
      uploadJobs: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true, status: true, youtubeUrl: true, visibility: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({
    videos: videos.map((v) => ({
      ...v,
      fileSizeBytes: Number(v.fileSizeBytes),
      createdAt: v.createdAt.toISOString(),
      updatedAt: v.updatedAt.toISOString(),
    })),
  });
}
