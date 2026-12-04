import { NextResponse } from "next/server";
import { prisma } from "@timeflow/db";
import { createUploadJobSchema } from "@timeflow/shared";
import { getSession } from "@/lib/auth";
import { enqueueYouTubeUploadJob } from "@/lib/queue";
import { UPLOAD_JOB_INCLUDE, serializeUploadJob } from "@/lib/upload-jobs";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const jobs = await prisma.uploadJob.findMany({
    where: { userId: session.userId },
    include: UPLOAD_JOB_INCLUDE,
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return NextResponse.json({ jobs: jobs.map(serializeUploadJob) });
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createUploadJobSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid upload request" },
        { status: 400 }
      );
    }

    const [video, channel] = await Promise.all([
      prisma.video.findFirst({
        where: { id: parsed.data.videoId, userId: session.userId },
      }),
      prisma.youTubeChannel.findFirst({
        where: { id: parsed.data.channelId, userId: session.userId },
      }),
    ]);

    if (!video) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }
    if (!channel) {
      return NextResponse.json({ error: "Connected YouTube channel not found" }, { status: 404 });
    }

    // Duplicate upload prevention on same video + channel
    if (!parsed.data.allowDuplicate) {
      const duplicate = await prisma.uploadJob.findFirst({
        where: {
          userId: session.userId,
          videoId: video.id,
          channelId: channel.id,
          status: { in: ["PENDING", "QUEUED", "RUNNING", "COMPLETED"] },
        },
      });
      if (duplicate) {
        return NextResponse.json(
          {
            error:
              duplicate.status === "COMPLETED"
                ? "This video has already been uploaded to this channel (enable 'Allow Duplicate' to upload again)."
                : "An upload job for this video and channel is already active.",
          },
          { status: 409 }
        );
      }
    }

    const uploadJob = await prisma.$transaction(async (tx) => {
      const created = await tx.uploadJob.create({
        data: {
          userId: session.userId,
          videoId: video.id,
          channelId: channel.id,
          status: "QUEUED",
          progress: 0,
          bytesUploaded: 0n,
          totalBytes: video.fileSizeBytes,
          visibility: parsed.data.visibility,
        },
        include: UPLOAD_JOB_INCLUDE,
      });

      await tx.video.update({
        where: { id: video.id },
        data: { workflowStatus: "UPLOADING" },
      });

      return created;
    });

    const queueMode = await enqueueYouTubeUploadJob({ uploadJobId: uploadJob.id });

    return NextResponse.json(
      { job: serializeUploadJob(uploadJob), queueMode },
      { status: 201 }
    );
  } catch (error) {
    console.error("[Uploads POST Error]", error);
    return NextResponse.json({ error: "Failed to enqueue upload job" }, { status: 500 });
  }
}
