import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { buildGoogleOAuthUrl, getGoogleOAuthConfig } from "@timeflow/shared/youtube";
import { getSession } from "@/lib/auth";

export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const oauth = getGoogleOAuthConfig();
  if (!oauth.configured) {
    return NextResponse.redirect(
      new URL("/channels?error=oauth_not_configured", process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000")
    );
  }

  const state = randomBytes(24).toString("hex");
  const cookieStore = await cookies();
  cookieStore.set("timeflow_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });

  const authUrl = buildGoogleOAuthUrl({
    clientId: oauth.clientId,
    redirectUri: oauth.redirectUri,
    state,
  });

  return NextResponse.redirect(authUrl);
}
