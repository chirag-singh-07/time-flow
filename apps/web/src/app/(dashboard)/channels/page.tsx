import React from "react";
import { redirect } from "next/navigation";
import { prisma } from "@timeflow/db";
import { getGoogleOAuthConfig } from "@timeflow/shared/youtube";
import { getSession } from "@/lib/auth";
import {
  YouTubeChannelsClient,
  type ChannelView,
} from "@/components/channels/YouTubeChannelsClient";

export default async function ChannelsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; connected?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");
  const resolved = await searchParams;

  const channels = await prisma.youTubeChannel.findMany({
    where: { userId: session.userId },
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
    orderBy: { createdAt: "desc" },
  });

  const oauth = getGoogleOAuthConfig();

  const mapped: ChannelView[] = channels.map((c) => ({
    ...c,
    tokenExpiresAt: c.tokenExpiresAt.toISOString(),
  }));

  return (
    <YouTubeChannelsClient
      oauthConfigured={oauth.configured}
      redirectUri={oauth.redirectUri}
      initialChannels={mapped}
      bannerError={resolved.error ?? null}
      bannerConnected={resolved.connected === "1"}
    />
  );
}
