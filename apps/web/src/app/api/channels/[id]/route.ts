import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@timeflow/db";
import { decryptSecret, encryptSecret } from "@timeflow/shared";
import {
  fetchYouTubeChannelProfile,
  getGoogleOAuthConfig,
  refreshGoogleAccessToken,
} from "@timeflow/shared/youtube";
import { getSession } from "@/lib/auth";

const patchChannelSchema = z.object({
  action: z.enum(["REFRESH", "SET_VERIFIED_PROJECT"]),
  isVerifiedProject: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const channel = await prisma.youTubeChannel.findFirst({
    where: { id, userId: session.userId },
  });
  if (!channel) {
    return NextResponse.json({ error: "Channel not found" }, { status: 404 });
  }

  const body = await request.json();
  const parsed = patchChannelSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  if (parsed.data.action === "SET_VERIFIED_PROJECT") {
    const updated = await prisma.youTubeChannel.update({
      where: { id },
      data: { isVerifiedProject: Boolean(parsed.data.isVerifiedProject) },
      select: {
        id: true,
        channelId: true,
        channelTitle: true,
        channelHandle: true,
        thumbnailUrl: true,
        subscriberCount: true,
        tokenExpiresAt: true,
        scope: true,
        isVerifiedProject: true,
        quotaUsedToday: true,
        status: true,
      },
    });
    return NextResponse.json({ channel: updated });
  }

  const oauth = getGoogleOAuthConfig();
  if (!oauth.configured) {
    return NextResponse.json(
      { error: "GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET not configured" },
      { status: 400 }
    );
  }

  const encSecret = process.env.ENCRYPTION_KEY || "";
  const refreshToken = decryptSecret(channel.encryptedRefreshToken, encSecret);
  const refreshed = await refreshGoogleAccessToken({
    refreshToken,
    clientId: oauth.clientId,
    clientSecret: oauth.clientSecret,
  });

  const profile = await fetchYouTubeChannelProfile(refreshed.accessToken);

  const updated = await prisma.youTubeChannel.update({
    where: { id },
    data: {
      channelTitle: profile.channelTitle,
      channelHandle: profile.channelHandle,
      thumbnailUrl: profile.thumbnailUrl,
      subscriberCount: profile.subscriberCount,
      encryptedAccessToken: encryptSecret(refreshed.accessToken, encSecret),
      tokenExpiresAt: refreshed.expiresAt,
      status: "CONNECTED",
    },
    select: {
      id: true,
      channelId: true,
      channelTitle: true,
      channelHandle: true,
      thumbnailUrl: true,
      subscriberCount: true,
      tokenExpiresAt: true,
      scope: true,
      isVerifiedProject: true,
      quotaUsedToday: true,
      status: true,
    },
  });

  return NextResponse.json({ channel: updated });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.youTubeChannel.findFirst({
    where: { id, userId: session.userId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Channel not found" }, { status: 404 });
  }

  await prisma.youTubeChannel.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
