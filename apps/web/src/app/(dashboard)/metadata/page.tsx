import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";
import { MetadataStudioClient } from "@/components/metadata/MetadataStudioClient";

export default async function MetadataPage({
  searchParams,
}: {
  searchParams: Promise<{ videoId?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  const resolved = await searchParams;

  const videos = await prisma.video.findMany({
    where: { userId: session.userId },
    include: {
      metadata: {
        select: {
          title: true,
          description: true,
          tags: true,
          hashtags: true,
          categoryId: true,
          playlistSuggestion: true,
          aiGenerated: true,
          modelUsed: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return (
    <MetadataStudioClient
      videos={videos}
      initialVideoId={resolved.videoId ?? null}
    />
  );
}
