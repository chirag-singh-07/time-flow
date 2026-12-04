"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ExternalLink,
  RefreshCw,
  Square,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { formatBytes, formatCountdown } from "@timeflow/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

export interface UploadVideoOption {
  id: string;
  title: string;
  durationSeconds: number;
  resolution: string;
  fileSizeBytes: number;
}

export interface UploadChannelOption {
  id: string;
  channelId: string;
  channelTitle: string;
  isVerifiedProject: boolean;
}

export interface UploadJobView {
  id: string;
  videoId: string;
  channelId: string;
  status: string;
  progress: number;
  bytesUploaded: number;
  totalBytes: number;
  youtubeVideoId: string | null;
  youtubeUrl: string | null;
  visibility: string;
  errorMessage: string | null;
  retryCount: number;
  createdAt: string;
  video: {
    id: string;
    title: string;
    durationSeconds: number;
    resolution: string;
    fileSizeBytes: number;
    workflowStatus: string;
  };
  channel: {
    id: string;
    channelId: string;
    channelTitle: string;
    isVerifiedProject: boolean;
  };
}

export function UploadManagerClient({
  videos,
  channels,
  initialJobs,
}: {
  videos: UploadVideoOption[];
  channels: UploadChannelOption[];
  initialJobs: UploadJobView[];
}) {
  const [jobs, setJobs] = useState<UploadJobView[]>(initialJobs);
  const [videoId, setVideoId] = useState(videos[0]?.id ?? "");
  const [channelId, setChannelId] = useState(channels[0]?.id ?? "");
  const [visibility, setVisibility] = useState<"PRIVATE" | "UNLISTED" | "PUBLIC">("PRIVATE");
  const [allowDuplicate, setAllowDuplicate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    const es = new EventSource("/api/uploads/stream");
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as { jobs?: UploadJobView[] };
        if (Array.isArray(data.jobs)) {
          setJobs(data.jobs);
        }
      } catch {
        // ignore
      }
    };
    return () => es.close();
  }, []);

  const selectedChannel = channels.find((c) => c.id === channelId);

  async function handleStartUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!videoId || !channelId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/uploads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId,
          channelId,
          visibility,
          allowDuplicate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error ?? "Failed to queue upload");
        return;
      }
      setJobs((prev) => [data.job, ...prev.filter((j) => j.id !== data.job.id)]);
      setFeedback(`Queued resumable upload (${data.queueMode})`);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAction(id: string, action: "CANCEL" | "RETRY") {
    await fetch(`/api/uploads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/uploads/${id}`, { method: "DELETE" });
    if (res.ok) {
      setJobs((prev) => prev.filter((j) => j.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Upload Manager
          </h1>
          <p className="text-sm text-slate-400">
            Resumable YouTube Data API v3 uploads with automatic thumbnail, metadata, and retry handling.
          </p>
        </div>
        {feedback && <Badge variant="accent">{feedback}</Badge>}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Upload Form */}
        <Card className="xl:col-span-5 h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UploadCloud className="h-4 w-4 text-indigo-400" />
              Queue YouTube Upload
            </CardTitle>
            <CardDescription>
              Uses official Google resumable upload protocol (5 MB aligned chunks)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {channels.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-400 space-y-2">
                <p>No YouTube channel connected yet.</p>
                <Link href="/channels" className="text-indigo-400 underline">
                  Connect your channel via Google OAuth 2.0
                </Link>
              </div>
            ) : videos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-400">
                No rendered MP4 videos yet. Render one in{" "}
                <Link href="/generator" className="text-indigo-400 underline">
                  Video Generator
                </Link>
                .
              </div>
            ) : (
              <form onSubmit={handleStartUpload} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Rendered Video</Label>
                  <Select value={videoId} onChange={(e) => setVideoId(e.target.value)}>
                    {videos.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.title} ({formatCountdown(v.durationSeconds).formatted} ·{" "}
                        {formatBytes(v.fileSizeBytes)})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Destination Channel</Label>
                  <Select value={channelId} onChange={(e) => setChannelId(e.target.value)}>
                    {channels.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.channelTitle}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Visibility</Label>
                  <Select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as typeof visibility)}
                  >
                    <option value="PRIVATE">Private</option>
                    <option value="UNLISTED">Unlisted</option>
                    <option value="PUBLIC">Public</option>
                  </Select>
                </div>

                {selectedChannel && !selectedChannel.isVerifiedProject && visibility !== "PRIVATE" && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>
                      This channel&apos;s Google Cloud project is marked as unverified; YouTube may override visibility to Private.
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <Label>Allow Duplicate Upload</Label>
                  <Switch checked={allowDuplicate} onCheckedChange={setAllowDuplicate} />
                </div>

                <Button type="submit" className="w-full" disabled={submitting}>
                  <UploadCloud className="h-4 w-4" />
                  <span>{submitting ? "Queueing..." : "Start Background Upload"}</span>
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        {/* Upload Queue */}
        <Card className="xl:col-span-7">
          <CardHeader>
            <CardTitle>Upload History & Active Queue ({jobs.length})</CardTitle>
            <CardDescription>Live byte-level progress from worker</CardDescription>
          </CardHeader>
          <CardContent>
            {jobs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 p-10 text-center text-xs text-slate-500">
                No YouTube upload jobs recorded yet.
              </div>
            ) : (
              <div className="space-y-3">
                {jobs.map((job) => (
                  <div
                    key={job.id}
                    className="rounded-2xl border border-white/[0.08] bg-[#090b12] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-medium text-white">{job.video.title}</p>
                        <p className="text-xs text-slate-400">
                          {job.channel.channelTitle} · {job.visibility} ·{" "}
                          {formatBytes(job.totalBytes)}
                        </p>
                      </div>
                      <Badge
                        variant={
                          job.status === "COMPLETED"
                            ? "success"
                            : job.status === "FAILED"
                            ? "danger"
                            : job.status === "RUNNING"
                            ? "accent"
                            : "warning"
                        }
                      >
                        {job.status}
                      </Badge>
                    </div>

                    <div className="space-y-1">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                        <div
                          className={`h-full transition-all duration-300 ${
                            job.status === "FAILED"
                              ? "bg-red-500"
                              : job.status === "COMPLETED"
                              ? "bg-emerald-500"
                              : "bg-indigo-500"
                          }`}
                          style={{ width: `${Math.min(100, Math.round(job.progress))}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                        <span>
                          {formatBytes(job.bytesUploaded)} / {formatBytes(job.totalBytes)}
                        </span>
                        <span>{job.progress.toFixed(1)}%</span>
                      </div>
                    </div>

                    {job.errorMessage && (
                      <div className="flex items-start gap-2 rounded-xl border border-red-500/25 bg-red-500/10 p-2.5 text-xs text-red-300">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span className="break-all">{job.errorMessage}</span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                      <div className="text-xs">
                        {job.youtubeUrl ? (
                          <a
                            href={job.youtubeUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-red-400 hover:text-red-300"
                          >
                            <span>Watch on YouTube ({job.youtubeVideoId})</span>
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : (
                          <span className="text-slate-500">Upload ID: {job.id}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {(job.status === "QUEUED" || job.status === "RUNNING") && (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => handleAction(job.id, "CANCEL")}
                          >
                            <Square className="h-3 w-3" />
                            <span>Cancel</span>
                          </Button>
                        )}
                        {(job.status === "FAILED" || job.status === "CANCELLED") && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleAction(job.id, "RETRY")}
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>Retry</span>
                          </Button>
                        )}
                        {job.status !== "RUNNING" && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleDelete(job.id)}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-red-400" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
