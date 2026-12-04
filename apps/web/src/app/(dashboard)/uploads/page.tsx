import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@timeflow/db";
import { getSession } from "@/lib/auth";
import { UPLOAD_JOB_INCLUDE, serializeUploadJob } from "@/lib/upload-jobs";
import {
  UploadManagerClient,
  type UploadVideoOption,
} from "@/components/uploads/UploadManagerClient";

export default async function UploadsPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  const [videos, channels, jobs] = await Promise.all([
    prisma.video.findMany({
      where: { userId: session.userId },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        title: true,
        durationSeconds: true,
        resolution: true,
        fileSizeBytes: true,
      },
      take: 50,
    }),
    prisma.youTubeChannel.findMany({
      where: { userId: session.userId },
      select: {
        id: true,
        channelId: true,
        channelTitle: true,
        isVerifiedProject: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.uploadJob.findMany({
      where: { userId: session.userId },
      include: UPLOAD_JOB_INCLUDE,
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  const mappedVideos: UploadVideoOption[] = videos.map((v) => ({
    ...v,
    fileSizeBytes: Number(v.fileSizeBytes),
  }));

  return (
    <UploadManagerClient
      videos={mappedVideos}
      channels={channels}
      initialJobs={jobs.map(serializeUploadJob)}
    />
  );
}
