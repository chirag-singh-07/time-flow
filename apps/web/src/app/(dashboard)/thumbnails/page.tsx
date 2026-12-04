import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";
import { ThumbnailStudioClient } from "@/components/thumbnails/ThumbnailStudioClient";

export default async function ThumbnailsPage({
  searchParams,
}: {
  searchParams: Promise<{ videoId?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  const resolved = await searchParams;

  const [videos, thumbnails] = await Promise.all([
    prisma.video.findMany({
      where: { userId: session.userId },
      orderBy: { createdAt: "desc" },
      select: { id: true, title: true, durationSeconds: true, resolution: true },
      take: 50,
    }),
    prisma.thumbnail.findMany({
      where: { userId: session.userId },
      include: {
        video: {
          select: { id: true, title: true, durationSeconds: true, resolution: true },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return (
    <ThumbnailStudioClient
      videos={videos}
      initialThumbnails={thumbnails.map((t) => ({
        ...t,
        createdAt: t.createdAt.toISOString(),
      }))}
      initialVideoId={resolved.videoId ?? null}
    />
  );
}
