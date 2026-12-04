import path from "node:path";
import { prisma } from "@timeflow/db";
import { decryptSecret, encryptSecret } from "@timeflow/shared";
import {
  getGoogleOAuthConfig,
  refreshGoogleAccessToken,
  uploadThumbnailToYouTube,
  uploadVideoResumableToYouTube,
} from "@timeflow/shared/youtube";
import { getWorkerStorageRoot } from "./env.js";

export interface UploadJobPayload {
  uploadJobId: string;
  publishAtIso?: string | null;
}

export async function processUploadJob(payload: UploadJobPayload): Promise<void> {
  const { uploadJobId } = payload;

  const job = await prisma.uploadJob.findUnique({
    where: { id: uploadJobId },
    include: {
      video: {
        include: {
          metadata: true,
          thumbnails: { orderBy: { createdAt: "desc" }, take: 1 },
        },
      },
      channel: true,
      scheduledPublication: true,
    },
  });

  if (!job) {
    throw new Error(`UploadJob ${uploadJobId} not found`);
  }
  if (job.status === "CANCELLED") {
    return;
  }

  await prisma.uploadJob.update({
    where: { id: uploadJobId },
    data: { status: "RUNNING", startedAt: new Date(), errorMessage: null },
  });

  const abortController = new AbortController();
  const cancelPoll = setInterval(async () => {
    try {
      const latest = await prisma.uploadJob.findUnique({
        where: { id: uploadJobId },
        select: { status: true },
      });
      if (latest?.status === "CANCELLED") {
        abortController.abort();
      }
    } catch {
      // ignore poll blip
    }
  }, 1500);

  try {
    const encSecret = process.env.ENCRYPTION_KEY || "";
    const oauth = getGoogleOAuthConfig();
    if (!oauth.configured) {
      throw new Error(
        "Google OAuth credentials (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET) are not configured."
      );
    }

    let accessToken = decryptSecret(job.channel.encryptedAccessToken, encSecret);
    if (job.channel.tokenExpiresAt.getTime() <= Date.now() + 60_000) {
      const refreshToken = decryptSecret(job.channel.encryptedRefreshToken, encSecret);
      const refreshed = await refreshGoogleAccessToken({
        refreshToken,
        clientId: oauth.clientId,
        clientSecret: oauth.clientSecret,
      });
      accessToken = refreshed.accessToken;
      await prisma.youTubeChannel.update({
        where: { id: job.channel.id },
        data: {
          encryptedAccessToken: encryptSecret(refreshed.accessToken, encSecret),
          tokenExpiresAt: refreshed.expiresAt,
        },
      });
    }

    const storageRoot = getWorkerStorageRoot();
    const videoAbsPath = path.resolve(storageRoot, job.video.filePath);

    const meta = job.video.metadata;
    const title = meta?.title || job.video.title;
    const hashtagsSuffix =
      meta?.hashtags?.length ? `\n\n${meta.hashtags.join(" ")}` : "";
    const description = `${meta?.description || "Countdown timer generated with TimeFlow Studio."}${hashtagsSuffix}`;
    const tags = meta?.tags || ["countdown timer"];
    const categoryId = meta?.categoryId || "27";

    const visibility = job.visibility.toLowerCase() as "private" | "unlisted" | "public";
    const publishAtIso =
      payload.publishAtIso ??
      (job.scheduledPublication?.scheduledAt
        ? job.scheduledPublication.scheduledAt.toISOString()
        : null);

    let lastPct = -1;
    const { youtubeVideoId, youtubeUrl } = await uploadVideoResumableToYouTube({
      accessToken,
      filePath: videoAbsPath,
      title,
      description,
      tags,
      categoryId,
      visibility,
      publishAtIso,
      signal: abortController.signal,
      onProgress: async (pct, bytesUploaded, totalBytes) => {
        if (pct - lastPct >= 5 || pct >= 100) {
          lastPct = pct;
          await prisma.uploadJob
            .update({
              where: { id: uploadJobId },
              data: {
                progress: pct,
                bytesUploaded: BigInt(bytesUploaded),
                totalBytes: BigInt(totalBytes),
              },
            })
            .catch(() => {});
        }
      },
    });

    let quotaCost = 1600;
    const latestThumb = job.video.thumbnails[0];
    if (latestThumb) {
      const thumbAbsPath = path.resolve(storageRoot, latestThumb.filePath);
      await uploadThumbnailToYouTube({
        accessToken,
        youtubeVideoId,
        thumbnailPath: thumbAbsPath,
      }).catch((thumbErr) => {
        console.warn("[Upload] Thumbnail upload warning:", thumbErr);
      });
      quotaCost += 50;
    }

    const finalWorkflowStatus = publishAtIso
      ? "SCHEDULED"
      : visibility === "public"
      ? "PUBLISHED"
      : "UPLOADED";

    await prisma.$transaction([
      prisma.uploadJob.update({
        where: { id: uploadJobId },
        data: {
          status: "COMPLETED",
          progress: 100,
          bytesUploaded: job.totalBytes,
          youtubeVideoId,
          youtubeUrl,
          completedAt: new Date(),
        },
      }),
      prisma.video.update({
        where: { id: job.videoId },
        data: { workflowStatus: finalWorkflowStatus },
      }),
      prisma.youTubeChannel.update({
        where: { id: job.channelId },
        data: { quotaUsedToday: { increment: quotaCost } },
      }),
    ]);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Upload failed";
    const isCancelled = message === "UPLOAD_CANCELLED" || abortController.signal.aborted;

    await prisma.$transaction([
      prisma.uploadJob.update({
        where: { id: uploadJobId },
        data: {
          status: isCancelled ? "CANCELLED" : "FAILED",
          errorMessage: isCancelled ? "Cancelled by user" : message.slice(0, 1000),
        },
      }),
      prisma.video.update({
        where: { id: job.videoId },
        data: { workflowStatus: isCancelled ? "CANCELLED" : "FAILED" },
      }),
    ]);

    if (!isCancelled) {
      throw err;
    }
  } finally {
    clearInterval(cancelPoll);
  }
}
