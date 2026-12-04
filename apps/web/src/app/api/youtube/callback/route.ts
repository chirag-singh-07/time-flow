import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@timeflow/db";
import { encryptSecret } from "@timeflow/shared";
import {
  exchangeGoogleOAuthCode,
  fetchYouTubeChannelProfile,
  getGoogleOAuthConfig,
} from "@timeflow/shared/youtube";
import { getSession } from "@/lib/auth";

export async function GET(request: Request) {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const session = await getSession();
  if (!session) {
    return NextResponse.redirect(new URL("/login", appUrl));
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  if (oauthError) {
    return NextResponse.redirect(
      new URL(`/channels?error=${encodeURIComponent(oauthError)}`, appUrl)
    );
  }

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("timeflow_oauth_state")?.value;
  cookieStore.delete("timeflow_oauth_state");

  if (!code || !state || !expectedState || state !== expectedState) {
    return NextResponse.redirect(new URL("/channels?error=invalid_oauth_state", appUrl));
  }

  const oauth = getGoogleOAuthConfig();
  if (!oauth.configured) {
    return NextResponse.redirect(new URL("/channels?error=oauth_not_configured", appUrl));
  }

  try {
    const tokens = await exchangeGoogleOAuthCode({
      code,
      clientId: oauth.clientId,
      clientSecret: oauth.clientSecret,
      redirectUri: oauth.redirectUri,
    });

    const profile = await fetchYouTubeChannelProfile(tokens.access_token);
    const encSecret = process.env.ENCRYPTION_KEY || "";

    const encryptedAccessToken = encryptSecret(tokens.access_token, encSecret);
    const encryptedRefreshToken = tokens.refresh_token
      ? encryptSecret(tokens.refresh_token, encSecret)
      : undefined;

    const existing = await prisma.youTubeChannel.findUnique({
      where: {
        userId_channelId: {
          userId: session.userId,
          channelId: profile.channelId,
        },
      },
    });

    const expiresAt = new Date(Date.now() + Number(tokens.expires_in || 3500) * 1000);

    if (existing) {
      await prisma.youTubeChannel.update({
        where: { id: existing.id },
        data: {
          channelTitle: profile.channelTitle,
          channelHandle: profile.channelHandle,
          thumbnailUrl: profile.thumbnailUrl,
          subscriberCount: profile.subscriberCount,
          encryptedAccessToken,
          ...(encryptedRefreshToken ? { encryptedRefreshToken } : {}),
          tokenExpiresAt: expiresAt,
          scope: tokens.scope || existing.scope,
          status: "CONNECTED",
        },
      });
    } else {
      if (!encryptedRefreshToken) {
        return NextResponse.redirect(
          new URL("/channels?error=missing_refresh_token", appUrl)
        );
      }
      await prisma.youTubeChannel.create({
        data: {
          userId: session.userId,
          channelId: profile.channelId,
          channelTitle: profile.channelTitle,
          channelHandle: profile.channelHandle,
          thumbnailUrl: profile.thumbnailUrl,
          subscriberCount: profile.subscriberCount,
          encryptedAccessToken,
          encryptedRefreshToken,
          tokenExpiresAt: expiresAt,
          scope: tokens.scope || "youtube.upload",
          isVerifiedProject: false,
          status: "CONNECTED",
        },
      });
    }

    return NextResponse.redirect(new URL("/channels?connected=1", appUrl));
  } catch (err) {
    console.error("[YouTube OAuth Callback Error]", err);
    const msg = err instanceof Error ? err.message : "oauth_callback_failed";
    return NextResponse.redirect(
      new URL(`/channels?error=${encodeURIComponent(msg.slice(0, 140))}`, appUrl)
    );
  }
}
