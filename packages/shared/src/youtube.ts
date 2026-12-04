import fs from "node:fs";
import fsp from "node:fs/promises";

export const YOUTUBE_OAUTH_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/youtube",
];

// Google resumable uploads require chunks in multiples of 256 KB
const UPLOAD_CHUNK_BYTES = 5 * 1024 * 1024; // 5 MB (20 * 256 KB)

export function getGoogleOAuthConfig() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() || "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
  const redirectUri =
    process.env.GOOGLE_REDIRECT_URI?.trim() ||
    `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/youtube/callback`;

  return {
    configured: Boolean(clientId && clientSecret),
    clientId,
    clientSecret,
    redirectUri,
  };
}

export function buildGoogleOAuthUrl(params: {
  clientId: string;
  redirectUri: string;
  state: string;
}): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", params.clientId);
  url.searchParams.set("redirect_uri", params.redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", YOUTUBE_OAUTH_SCOPES.join(" "));
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("include_granted_scopes", "true");
  url.searchParams.set("state", params.state);
  return url.toString();
}

export interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
  token_type: string;
}

export async function exchangeGoogleOAuthCode(params: {
  code: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}): Promise<GoogleTokenResponse> {
  const body = new URLSearchParams({
    code: params.code,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    grant_type: "authorization_code",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = (await res.json()) as GoogleTokenResponse & {
    error?: string;
    error_description?: string;
  };
  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description || data.error || `Google OAuth token exchange failed (${res.status})`
    );
  }
  return data;
}

export async function refreshGoogleAccessToken(params: {
  refreshToken: string;
  clientId: string;
  clientSecret: string;
}): Promise<{ accessToken: string; expiresAt: Date }> {
  const body = new URLSearchParams({
    refresh_token: params.refreshToken,
    client_id: params.clientId,
    client_secret: params.clientSecret,
    grant_type: "refresh_token",
  });

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: body.toString(),
  });

  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(
      data.error_description || data.error || `Failed to refresh Google access token (${res.status})`
    );
  }

  const expiresInSec = Number(data.expires_in || 3500);
  return {
    accessToken: data.access_token,
    expiresAt: new Date(Date.now() + expiresInSec * 1000),
  };
}

export interface YouTubeChannelProfile {
  channelId: string;
  channelTitle: string;
  channelHandle: string | null;
  thumbnailUrl: string | null;
  subscriberCount: number | null;
}

export async function fetchYouTubeChannelProfile(
  accessToken: string
): Promise<YouTubeChannelProfile> {
  const res = await fetch(
    "https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true",
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      snippet?: {
        title?: string;
        customUrl?: string;
        thumbnails?: { default?: { url?: string }; medium?: { url?: string } };
      };
      statistics?: { subscriberCount?: string };
    }>;
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(
      data.error?.message || `YouTube channels.list failed (${res.status})`
    );
  }

  const first = data.items?.[0];
  if (!first) {
    throw new Error("No YouTube channel found on this Google account");
  }

  return {
    channelId: first.id,
    channelTitle: first.snippet?.title || "YouTube Channel",
    channelHandle: first.snippet?.customUrl ?? null,
    thumbnailUrl:
      first.snippet?.thumbnails?.medium?.url ??
      first.snippet?.thumbnails?.default?.url ??
      null,
    subscriberCount: first.statistics?.subscriberCount
      ? Number(first.statistics.subscriberCount)
      : null,
  };
}

export function buildContentRangeHeader(start: number, endInclusive: number, total: number): string {
  return `bytes ${start}-${endInclusive}/${total}`;
}

export async function uploadVideoResumableToYouTube(params: {
  accessToken: string;
  filePath: string;
  title: string;
  description: string;
  tags: string[];
  categoryId: string;
  visibility: "private" | "unlisted" | "public";
  publishAtIso?: string | null;
  signal?: AbortSignal;
  onProgress?: (pct: number, bytesUploaded: number, totalBytes: number) => void;
}): Promise<{ youtubeVideoId: string; youtubeUrl: string }> {
  const stat = await fsp.stat(params.filePath);
  const totalBytes = stat.size;
  if (totalBytes <= 0) {
    throw new Error("Video file is empty");
  }

  const statusBody: Record<string, unknown> = {
    privacyStatus: params.publishAtIso ? "private" : params.visibility,
    selfDeclaredMadeForKids: false,
  };
  if (params.publishAtIso) {
    statusBody.publishAt = params.publishAtIso;
  }

  const initRes = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      signal: params.signal,
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Length": String(totalBytes),
        "X-Upload-Content-Type": "video/mp4",
      },
      body: JSON.stringify({
        snippet: {
          title: params.title.slice(0, 100),
          description: params.description.slice(0, 5000),
          tags: params.tags.slice(0, 30),
          categoryId: params.categoryId || "27",
        },
        status: statusBody,
      }),
    }
  );

  if (!initRes.ok) {
    const errText = await initRes.text().catch(() => "");
    throw new Error(`YouTube resumable init failed (${initRes.status}): ${errText.slice(0, 400)}`);
  }

  const sessionUri = initRes.headers.get("location");
  if (!sessionUri) {
    throw new Error("YouTube resumable upload did not return a session Location URL");
  }

  const fd = await fsp.open(params.filePath, "r");
  let offset = 0;
  let retries = 0;

  try {
    while (offset < totalBytes) {
      if (params.signal?.aborted) {
        throw new Error("UPLOAD_CANCELLED");
      }

      const chunkSize = Math.min(UPLOAD_CHUNK_BYTES, totalBytes - offset);
      const buffer = Buffer.allocUnsafe(chunkSize);
      const { bytesRead } = await fd.read(buffer, 0, chunkSize, offset);
      const slice = bytesRead === chunkSize ? buffer : buffer.subarray(0, bytesRead);
      const endInclusive = offset + slice.length - 1;

      const putRes = await fetch(sessionUri, {
        method: "PUT",
        signal: params.signal,
        headers: {
          "Content-Length": String(slice.length),
          "Content-Range": buildContentRangeHeader(offset, endInclusive, totalBytes),
          "Content-Type": "video/mp4",
        },
        body: slice,
      });

      if (putRes.status === 308) {
        retries = 0;
        const rangeHdr = putRes.headers.get("range");
        if (rangeHdr) {
          const match = rangeHdr.match(/bytes=0-(\d+)/);
          offset = match?.[1] ? Number(match[1]) + 1 : endInclusive + 1;
        } else {
          offset = endInclusive + 1;
        }
        const pct = Math.min(99, (offset / totalBytes) * 100);
        params.onProgress?.(Number(pct.toFixed(1)), offset, totalBytes);
        continue;
      }

      if (putRes.status === 200 || putRes.status === 201) {
        const videoData = (await putRes.json()) as { id?: string };
        if (!videoData.id) {
          throw new Error("YouTube upload completed without returning a video ID");
        }
        params.onProgress?.(100, totalBytes, totalBytes);
        return {
          youtubeVideoId: videoData.id,
          youtubeUrl: `https://www.youtube.com/watch?v=${videoData.id}`,
        };
      }

      if (putRes.status >= 500 && retries < 3) {
        retries++;
        await new Promise((r) => setTimeout(r, 1500 * Math.pow(2, retries)));
        continue;
      }

      const errText = await putRes.text().catch(() => "");
      throw new Error(`YouTube chunk upload failed (${putRes.status}): ${errText.slice(0, 400)}`);
    }
  } finally {
    await fd.close();
  }

  throw new Error("YouTube upload loop exited unexpectedly");
}

export async function uploadThumbnailToYouTube(params: {
  accessToken: string;
  youtubeVideoId: string;
  thumbnailPath: string;
}): Promise<void> {
  if (!fs.existsSync(params.thumbnailPath)) return;
  const imgBuf = await fsp.readFile(params.thumbnailPath);

  const res = await fetch(
    `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(
      params.youtubeVideoId
    )}&uploadType=media`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "Content-Type": "image/png",
      },
      body: imgBuf,
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`YouTube thumbnail upload failed (${res.status}): ${errText.slice(0, 300)}`);
  }
}

export async function updateYouTubeVideoVisibility(params: {
  accessToken: string;
  youtubeVideoId: string;
  visibility: "private" | "unlisted" | "public";
}): Promise<void> {
  const res = await fetch(
    "https://www.googleapis.com/youtube/v3/videos?part=status",
    {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        id: params.youtubeVideoId,
        status: {
          privacyStatus: params.visibility,
          selfDeclaredMadeForKids: false,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`YouTube visibility update failed (${res.status}): ${errText.slice(0, 300)}`);
  }
}
