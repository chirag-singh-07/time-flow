"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Download,
  Film,
  HardDrive,
  Play,
  RefreshCw,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  ASPECT_RATIOS,
  FPS_OPTIONS,
  RENDER_STRATEGIES,
  RESOLUTION_PRESETS,
  formatBytes,
  formatCountdown,
  type AspectRatio,
  type FpsOption,
  type RenderStrategy,
  type ResolutionPreset,
} from "@timeflow/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

export interface TimerOption {
  id: string;
  name: string;
  style: string;
  durationSeconds: number;
  resolution: ResolutionPreset;
  aspectRatio: AspectRatio;
  fps: number;
}

export interface RenderJobView {
  id: string;
  timerConfigId: string;
  timerName: string;
  timerStyle: string;
  durationSeconds: number;
  status: string;
  strategy: string;
  progress: number;
  currentFrame: number;
  totalFrames: number;
  fps: number;
  resolution: string;
  aspectRatio: string;
  bitrateKbps: number;
  errorMessage: string | null;
  retryCount: number;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  video: {
    id: string;
    title: string;
    filePath: string;
    fileSizeBytes: number;
    codec: string;
    audioCodec: string | null;
    durationSeconds: number;
    workflowStatus: string;
  } | null;
}

interface CapabilitiesView {
  ffmpegAvailable: boolean;
  ffprobeAvailable: boolean;
  hardwareEncoders: string[];
  selectedEncoder: string;
  freeDiskBytes: number;
  redisConnected: boolean;
  queueMode: "bullmq" | "db-queue";
}

export function VideoGeneratorClient({
  timers,
  initialJobs,
}: {
  timers: TimerOption[];
  initialJobs: RenderJobView[];
}) {
  const [jobs, setJobs] = useState<RenderJobView[]>(initialJobs);
  const [caps, setCaps] = useState<CapabilitiesView | null>(null);

  const [selectedTimerId, setSelectedTimerId] = useState(timers[0]?.id ?? "");
  const [titleOverride, setTitleOverride] = useState("");
  const [durationMode, setDurationMode] = useState<"CONFIG" | "5" | "10" | "30">("CONFIG");
  const [resolution, setResolution] = useState<ResolutionPreset>(
    timers[0]?.resolution ?? "1080p"
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(
    timers[0]?.aspectRatio ?? "16:9"
  );
  const [fps, setFps] = useState<FpsOption>((timers[0]?.fps as FpsOption) ?? 30);
  const [bitrateKbps, setBitrateKbps] = useState(8000);
  const [strategy, setStrategy] = useState<RenderStrategy>("AUTO");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [previewVideo, setPreviewVideo] = useState<{ id: string; title: string } | null>(
    null
  );

  useEffect(() => {
    fetch("/api/system/capabilities")
      .then((r) => r.json())
      .then((d) => {
        if (!d.error) setCaps(d);
      })
      .catch(() => {});
  }, []);

  // Subscribe to SSE real-time render progress
  useEffect(() => {
    const es = new EventSource("/api/render-jobs/stream");
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as { jobs?: RenderJobView[] };
        if (Array.isArray(data.jobs)) {
          setJobs(data.jobs);
        }
      } catch {
        // ignore malformed chunk
      }
    };
    return () => es.close();
  }, []);

  function onSelectTimer(id: string) {
    setSelectedTimerId(id);
    const match = timers.find((t) => t.id === id);
    if (match) {
      setResolution(match.resolution);
      setAspectRatio(match.aspectRatio);
      setFps((match.fps as FpsOption) || 30);
    }
  }

  async function handleStartRender(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedTimerId) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/render-jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timerConfigId: selectedTimerId,
          title: titleOverride.trim() || undefined,
          durationOverrideSeconds:
            durationMode === "CONFIG" ? undefined : Number(durationMode),
          resolution,
          aspectRatio,
          fps,
          bitrateKbps,
          strategy,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error ?? "Failed to enqueue render job");
        return;
      }
      setJobs((prev) => [data.job, ...prev.filter((j) => j.id !== data.job.id)]);
      setFeedback(
        `Queued render job (${data.queueMode === "bullmq" ? "BullMQ/Redis" : "PostgreSQL worker queue"})`
      );
      setTitleOverride("");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJobAction(id: string, action: "CANCEL" | "RETRY") {
    await fetch(`/api/render-jobs/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
  }

  async function handleDeleteJob(id: string) {
    const res = await fetch(`/api/render-jobs/${id}`, { method: "DELETE" });
    if (res.ok) {
      setJobs((prev) => prev.filter((j) => j.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Video Generator
          </h1>
          <p className="text-sm text-slate-400">
            Queue deterministic Remotion & FFmpeg MP4 renders with real-time progress and output validation.
          </p>
        </div>
        {feedback && <Badge variant="accent">{feedback}</Badge>}
      </div>

      {/* System Capabilities Banner */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] text-slate-400">FFmpeg / FFprobe</p>
              <p className="mt-1 text-sm font-semibold text-white">
                {caps ? (caps.ffmpegAvailable ? "Ready" : "Missing") : "Checking..."}
              </p>
            </div>
            <CheckCircle2
              className={`h-5 w-5 ${
                caps?.ffmpegAvailable ? "text-emerald-400" : "text-slate-500"
              }`}
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] text-slate-400">Active Codec</p>
              <p className="mt-1 text-sm font-semibold text-white">
                {caps ? `${caps.selectedEncoder} (MP4)` : "..."}
              </p>
            </div>
            <Cpu className="h-5 w-5 text-indigo-400" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] text-slate-400">Free Disk Space</p>
              <p className="mt-1 text-sm font-semibold text-white tabular-nums">
                {caps ? formatBytes(caps.freeDiskBytes) : "..."}
              </p>
            </div>
            <HardDrive className="h-5 w-5 text-cyan-400" />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-[11px] text-slate-400">Worker Queue Mode</p>
              <p className="mt-1 text-sm font-semibold text-white">
                {caps
                  ? caps.queueMode === "bullmq"
                    ? "BullMQ (Redis)"
                    : "DB Queue (Worker)"
                  : "..."}
              </p>
            </div>
            <Film className="h-5 w-5 text-violet-400" />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Render Configuration Form */}
        <Card className="xl:col-span-5 h-fit">
          <CardHeader>
            <CardTitle>Render Configuration</CardTitle>
            <CardDescription>
              Select a saved timer configuration and output video parameters.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {timers.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-400">
                No saved timer configurations yet. Create one in{" "}
                <Link href="/timer-studio" className="text-indigo-400 underline">
                  Timer Studio
                </Link>
                .
              </div>
            ) : (
              <form onSubmit={handleStartRender} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Timer Configuration</Label>
                  <Select
                    value={selectedTimerId}
                    onChange={(e) => onSelectTimer(e.target.value)}
                  >
                    {timers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({formatCountdown(t.durationSeconds).formatted} · {t.style})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Output Title (Optional)</Label>
                  <Input
                    value={titleOverride}
                    onChange={(e) => setTitleOverride(e.target.value)}
                    placeholder="Uses timer name by default"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Duration Mode</Label>
                  <Select
                    value={durationMode}
                    onChange={(e) =>
                      setDurationMode(e.target.value as "CONFIG" | "5" | "10" | "30")
                    }
                  >
                    <option value="CONFIG">Use Timer Configuration Duration</option>
                    <option value="5">5 Seconds (Quick Verification Render)</option>
                    <option value="10">10 Seconds (Preview Clip)</option>
                    <option value="30">30 Seconds (Short Clip)</option>
                  </Select>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="space-y-1">
                    <Label>Resolution</Label>
                    <Select
                      value={resolution}
                      onChange={(e) => setResolution(e.target.value as ResolutionPreset)}
                    >
                      {RESOLUTION_PRESETS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Aspect</Label>
                    <Select
                      value={aspectRatio}
                      onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
                    >
                      {ASPECT_RATIOS.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>FPS</Label>
                    <Select
                      value={fps}
                      onChange={(e) => setFps(Number(e.target.value) as FpsOption)}
                    >
                      {FPS_OPTIONS.map((f) => (
                        <option key={f} value={f}>
                          {f} FPS
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Video Bitrate (kbps)</Label>
                    <Input
                      type="number"
                      min={1000}
                      max={50000}
                      value={bitrateKbps}
                      onChange={(e) => setBitrateKbps(Number(e.target.value) || 8000)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Render Strategy</Label>
                    <Select
                      value={strategy}
                      onChange={(e) => setStrategy(e.target.value as RenderStrategy)}
                    >
                      {RENDER_STRATEGIES.map((s) => (
                        <option key={s} value={s}>
                          {s === "AUTO"
                            ? "Auto (Hybrid)"
                            : s === "FFMPEG_FAST_PATH"
                            ? "FFmpeg Fast-Path"
                            : "Remotion (React)"}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={submitting}>
                  <Film className="h-4 w-4" />
                  <span>{submitting ? "Queueing..." : "Start Background Render"}</span>
                </Button>

                <p className="text-[11px] text-slate-500">
                  Ensure the worker process is running (`npm run dev:all` or `npm run dev --workspace=@timeflow/worker`).
                </p>
              </form>
            )}
          </CardContent>
        </Card>

        {/* Live Render Queue */}
        <Card className="xl:col-span-7">
          <CardHeader>
            <CardTitle>Render Queue & Outputs ({jobs.length})</CardTitle>
            <CardDescription>
              Real-time Server-Sent Events stream from background workers
            </CardDescription>
          </CardHeader>
          <CardContent>
            {jobs.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 p-10 text-center text-xs text-slate-500">
                No render jobs yet. Queue a render from the left panel.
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
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-white">
                            {job.video?.title || job.timerName}
                          </span>
                          <Badge variant="muted">{job.strategy}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
                          {formatCountdown(job.durationSeconds).formatted} · {job.resolution} (
                          {job.aspectRatio}) · {job.fps} FPS · {job.bitrateKbps} kbps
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

                    {/* Progress Bar */}
                    <div className="space-y-1">
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                        <div
                          className={`h-full transition-all duration-300 ${
                            job.status === "FAILED"
                              ? "bg-red-500"
                              : job.status === "COMPLETED"
                              ? "bg-emerald-500"
                              : "bg-gradient-to-r from-indigo-500 to-blue-500"
                          }`}
                          style={{ width: `${Math.min(100, Math.round(job.progress))}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                        <span>
                          Frame {job.currentFrame.toLocaleString()} /{" "}
                          {job.totalFrames.toLocaleString()}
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

                    {/* Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {job.video ? (
                          <span>
                            {job.video.codec.toUpperCase()}
                            {job.video.audioCodec ? ` + ${job.video.audioCodec.toUpperCase()}` : ""} ·{" "}
                            {formatBytes(job.video.fileSizeBytes)}
                          </span>
                        ) : (
                          <span>Job ID: {job.id}</span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {(job.status === "QUEUED" || job.status === "RUNNING") && (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => handleJobAction(job.id, "CANCEL")}
                          >
                            <Square className="h-3 w-3" />
                            <span>Cancel</span>
                          </Button>
                        )}
                        {(job.status === "FAILED" || job.status === "CANCELLED") && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleJobAction(job.id, "RETRY")}
                          >
                            <RefreshCw className="h-3 w-3" />
                            <span>Retry</span>
                          </Button>
                        )}
                        {job.video && (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                setPreviewVideo({
                                  id: job.video!.id,
                                  title: job.video!.title,
                                })
                              }
                            >
                              <Play className="h-3 w-3" />
                              <span>Preview</span>
                            </Button>
                            <a
                              href={`/api/videos/${job.video.id}/download?download=1`}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-500"
                            >
                              <Download className="h-3 w-3" />
                              <span>MP4</span>
                            </a>
                            <a
                              href={`/api/videos/${job.video.id}/bundle`}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25"
                              title="Download MP4 + Thumbnail + Metadata ZIP"
                            >
                              <Download className="h-3 w-3" />
                              <span>Bundle (.zip)</span>
                            </a>
                          </>
                        )}
                        {job.status !== "RUNNING" && (
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleDeleteJob(job.id)}
                            title="Delete job and file"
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

      {/* Inline Video Preview Modal */}
      {previewVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-4xl rounded-2xl border border-white/15 bg-[#0d1019] p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">{previewVideo.title}</h3>
              <Button
                size="icon"
                variant="ghost"
                onClick={() => setPreviewVideo(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <video
              controls
              autoPlay
              className="w-full rounded-xl bg-black max-h-[75vh]"
              src={`/api/videos/${previewVideo.id}/download`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
