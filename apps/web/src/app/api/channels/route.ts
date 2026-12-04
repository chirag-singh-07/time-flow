import { NextResponse } from "next/server";
import { prisma } from "@timeflow/db";
import { getGoogleOAuthConfig } from "@timeflow/shared/youtube";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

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
      createdAt: true,
      updatedAt: true,
    },
    orderBy: { createdAt: "desc" },
  });

  const oauth = getGoogleOAuthConfig();

  return NextResponse.json({
    oauthConfigured: oauth.configured,
    redirectUri: oauth.redirectUri,
    channels,
  });
}
