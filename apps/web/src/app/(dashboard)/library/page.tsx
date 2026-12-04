import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";
import { VideoLibraryClient } from "@/components/library/VideoLibraryClient";

export default async function LibraryPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const videos = await prisma.video.findMany({
    where: { userId: session.userId },
    include: {
      thumbnails: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true, titleText: true, templateName: true },
      },
      metadata: { select: { title: true } },
      uploadJobs: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { id: true, status: true, youtubeUrl: true, visibility: true },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return (
    <VideoLibraryClient
      initialVideos={videos.map((v) => ({
        ...v,
        fileSizeBytes: Number(v.fileSizeBytes),
        createdAt: v.createdAt.toISOString(),
      }))}
    />
  );
}
