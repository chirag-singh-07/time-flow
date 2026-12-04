"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Youtube,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";

export interface ChannelView {
  id: string;
  channelId: string;
  channelTitle: string;
  channelHandle: string | null;
  thumbnailUrl: string | null;
  subscriberCount: number | null;
  tokenExpiresAt: string;
  scope: string;
  isVerifiedProject: boolean;
  quotaUsedToday: number;
  status: string;
}

export function YouTubeChannelsClient({
  oauthConfigured,
  redirectUri,
  initialChannels,
  bannerError,
  bannerConnected,
}: {
  oauthConfigured: boolean;
  redirectUri: string;
  initialChannels: ChannelView[];
  bannerError?: string | null;
  bannerConnected?: boolean;
}) {
  const [channels, setChannels] = useState<ChannelView[]>(initialChannels);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(
    bannerConnected ? "YouTube channel connected securely via Google OAuth 2.0." : null
  );

  async function refreshChannel(id: string) {
    setBusyId(id);
    setMsg(null);
    try {
      const res = await fetch(`/api/channels/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "REFRESH" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(data.error ?? "Failed to refresh channel");
        return;
      }
      setChannels((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...data.channel } : c))
      );
      setMsg("Refreshed OAuth access token and channel stats");
    } finally {
      setBusyId(null);
    }
  }

  async function toggleVerifiedProject(id: string, nextVal: boolean) {
    const res = await fetch(`/api/channels/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "SET_VERIFIED_PROJECT",
        isVerifiedProject: nextVal,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setChannels((prev) =>
        prev.map((c) => (c.id === id ? { ...c, ...data.channel } : c))
      );
    }
  }

  async function disconnectChannel(id: string) {
    const res = await fetch(`/api/channels/${id}`, { method: "DELETE" });
    if (res.ok) {
      setChannels((prev) => prev.filter((c) => c.id !== id));
      setMsg("Disconnected YouTube channel");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            YouTube Channels
          </h1>
          <p className="text-sm text-slate-400">
            Connect channels via official Google OAuth 2.0 with AES-256-GCM encrypted token storage.
          </p>
        </div>

        {oauthConfigured ? (
          <a
            href="/api/youtube/oauth/start"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 px-4 text-sm font-medium text-white shadow-lg shadow-red-600/20 hover:from-red-500 hover:to-rose-500"
          >
            <Youtube className="h-4 w-4" />
            <span>Connect YouTube Channel</span>
          </a>
        ) : (
          <Badge variant="warning">OAuth Credentials Needed in .env</Badge>
        )}
      </div>

      {bannerError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>OAuth error: {bannerError}</span>
        </div>
      )}

      {msg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}

      {/* OAuth Setup Status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-indigo-400" />
            Google OAuth 2.0 & API Quota Policy
          </CardTitle>
          <CardDescription>
            TimeFlow Studio never asks for your Google password and encrypts all OAuth tokens at rest.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs text-slate-300">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#090b12] p-3">
            <span>
              Server OAuth Configuration:{" "}
              <strong className={oauthConfigured ? "text-emerald-400" : "text-amber-300"}>
                {oauthConfigured ? "Configured" : "Not Configured"}
              </strong>
            </span>
            <span className="text-slate-400 font-mono text-[11px]">
              Redirect URI: {redirectUri}
            </span>
          </div>

          {!oauthConfigured && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-amber-200 space-y-1">
              <p className="font-semibold">How to enable Google OAuth 2.0:</p>
              <p>
                Set <code className="text-white">GOOGLE_CLIENT_ID</code>,{" "}
                <code className="text-white">GOOGLE_CLIENT_SECRET</code>, and{" "}
                <code className="text-white">GOOGLE_REDIRECT_URI</code> in your server{" "}
                <code className="text-white">.env</code>, enable the YouTube Data API v3 in Google Cloud Console, and restart the server. See{" "}
                <code className="text-white">YOUTUBE_SETUP_GUIDE.txt</code> in the repository root for step-by-step instructions.
              </p>
            </div>
          )}

          <div className="rounded-xl border border-white/[0.06] bg-[#090b12] p-3.5 text-slate-400 space-y-1">
            <p className="font-medium text-slate-200">
              Unverified API Project Restriction Notice
            </p>
            <p>
              Google Cloud projects that have not completed YouTube API Services compliance verification restrict uploaded videos to <strong>Private</strong> visibility until audited (standard daily quota: 10,000 units; 1 video upload = 1,600 units).
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Connected Channels */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-white">
          Connected Channels ({channels.length})
        </h2>

        {channels.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-xs text-slate-500">
              No YouTube channels connected yet.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {channels.map((ch) => (
              <Card key={ch.id}>
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {ch.thumbnailUrl ? (
                        <img
                          src={ch.thumbnailUrl}
                          alt={ch.channelTitle}
                          className="h-12 w-12 rounded-full border border-white/10"
                        />
                      ) : (
                        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 text-red-400">
                          <Youtube className="h-6 w-6" />
                        </div>
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-semibold text-white">
                            {ch.channelTitle}
                          </h3>
                          <Badge variant="success">{ch.status}</Badge>
                        </div>
                        <p className="text-xs text-slate-400">
                          {ch.channelHandle || ch.channelId}
                          {ch.subscriberCount !== null
                            ? ` · ${ch.subscriberCount.toLocaleString()} subscribers`
                            : ""}
                        </p>
                      </div>
                    </div>

                    <a
                      href={`https://www.youtube.com/channel/${ch.channelId}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-slate-400 hover:text-white"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </div>

                  {!ch.isVerifiedProject && (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>
                        Unverified Google Cloud project: YouTube may lock uploads to Private.
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl border border-white/[0.06] bg-[#090b12] p-3">
                      <span className="text-slate-400">Quota Used Today</span>
                      <p className="mt-1 font-semibold text-white tabular-nums">
                        {ch.quotaUsedToday.toLocaleString()} / 10,000 units
                      </p>
                    </div>
                    <div className="rounded-xl border border-white/[0.06] bg-[#090b12] p-3">
                      <span className="text-slate-400">Access Token Expiry</span>
                      <p className="mt-1 font-semibold text-white tabular-nums">
                        {new Date(ch.tokenExpiresAt).toLocaleTimeString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={ch.isVerifiedProject}
                        onCheckedChange={(v) => toggleVerifiedProject(ch.id, v)}
                      />
                      <span className="text-xs text-slate-300">Audited API Project</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === ch.id}
                        onClick={() => refreshChannel(ch.id)}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Refresh</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => disconnectChannel(ch.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Disconnect</span>
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
