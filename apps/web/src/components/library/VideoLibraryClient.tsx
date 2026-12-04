"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Play,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { formatBytes, formatCountdown } from "@timeflow/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

export interface LibraryVideoItem {
  id: string;
  title: string;
  durationSeconds: number;
  resolution: string;
  aspectRatio: string;
  fps: number;
  fileSizeBytes: number;
  workflowStatus: string;
  createdAt: string;
  thumbnails: Array<{ id: string; titleText: string; templateName: string }>;
  metadata: { title: string } | null;
  uploadJobs: Array<{
    id: string;
    status: string;
    youtubeUrl: string | null;
    visibility: string;
  }>;
}

export function VideoLibraryClient({
  initialVideos,
}: {
  initialVideos: LibraryVideoItem[];
}) {
  const [videos, setVideos] = useState<LibraryVideoItem[]>(initialVideos);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [sortBy, setSortBy] = useState<"NEWEST" | "OLDEST" | "DURATION" | "SIZE">("NEWEST");
  const [previewVideo, setPreviewVideo] = useState<{ id: string; title: string } | null>(
    null
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = videos.filter((v) => {
      if (statusFilter !== "ALL" && v.workflowStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        (v.metadata?.title.toLowerCase().includes(q) ?? false) ||
        v.resolution.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === "OLDEST") return a.createdAt.localeCompare(b.createdAt);
      if (sortBy === "DURATION") return b.durationSeconds - a.durationSeconds;
      if (sortBy === "SIZE") return b.fileSizeBytes - a.fileSizeBytes;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [videos, search, statusFilter, sortBy]);

  async function handleDelete(id: string) {
    const res = await fetch(`/api/videos/${id}`, { method: "DELETE" });
    if (res.ok) {
      setVideos((prev) => prev.filter((v) => v.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Video Library
          </h1>
          <p className="text-sm text-slate-400">
            Browse rendered countdown MP4s, thumbnails, metadata, and download or preview outputs.
          </p>
        </div>
        <Badge variant="accent">{videos.length} Rendered Videos</Badge>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2 relative">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, metadata, or resolution..."
            className="pl-9"
          />
        </div>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">All Statuses</option>
          <option value="RENDERED">Rendered</option>
          <option value="UPLOADED">Uploaded</option>
          <option value="SCHEDULED">Scheduled</option>
          <option value="PUBLISHED">Published</option>
        </Select>
        <Select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
        >
          <option value="NEWEST">Newest First</option>
          <option value="OLDEST">Oldest First</option>
          <option value="DURATION">Longest Duration</option>
          <option value="SIZE">Largest File Size</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-xs text-slate-400">
            No videos found. Render one in{" "}
            <Link href="/generator" className="text-indigo-400 underline">
              Video Generator
            </Link>
            .
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((video) => {
            const thumb = video.thumbnails[0];
            const upload = video.uploadJobs[0];
            return (
              <Card key={video.id} className="overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="relative aspect-video bg-[#06070c] border-b border-white/[0.06] flex items-center justify-center">
                    {thumb ? (
                      <img
                        src={`/api/thumbnails/${thumb.id}/image`}
                        alt={video.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-slate-500">
                        <Film className="h-8 w-8" />
                        <span className="text-[11px]">No thumbnail generated</span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setPreviewVideo({ id: video.id, title: video.title })}
                      className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/75 text-white border border-white/20 hover:bg-indigo-600 transition-colors cursor-pointer"
                      title="Preview MP4"
                    >
                      <Play className="h-4 w-4" />
                    </button>
                  </div>

                  <CardContent className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-semibold text-white line-clamp-1">
                        {video.metadata?.title || video.title}
                      </h3>
                      <Badge variant="accent">{video.workflowStatus}</Badge>
                    </div>
                    <p className="text-xs text-slate-400 tabular-nums">
                      {formatCountdown(video.durationSeconds).formatted} · {video.resolution} (
                      {video.aspectRatio}) · {video.fps} FPS · {formatBytes(video.fileSizeBytes)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Created {new Date(video.createdAt).toLocaleString()}
                    </p>
                  </CardContent>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-3 bg-[#090b12]">
                  <div className="flex items-center gap-1.5">
                    <Link
                      href={`/thumbnails?videoId=${video.id}`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 px-2.5 text-xs text-slate-300 hover:bg-white/5"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      <span>Thumbnail</span>
                    </Link>
                    <Link
                      href={`/metadata?videoId=${video.id}`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 px-2.5 text-xs text-slate-300 hover:bg-white/5"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Metadata</span>
                    </Link>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {upload?.youtubeUrl && (
                      <a
                        href={upload.youtubeUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-red-400 hover:bg-white/5"
                        title="Open on YouTube"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <a
                      href={`/api/videos/${video.id}/download?download=1`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-medium text-white hover:bg-indigo-500"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>MP4</span>
                    </a>
                    <a
                      href={`/api/videos/${video.id}/bundle`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25"
                      title="Download MP4 + Thumbnail + Metadata ZIP"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Bundle (.zip)</span>
                    </a>
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => handleDelete(video.id)}
                      title="Delete video"
                    >
                      <Trash2 className="h-3.5 w-3.5 text-red-400" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {previewVideo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-4xl rounded-2xl border border-white/15 bg-[#0d1019] p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">{previewVideo.title}</h3>
              <Button size="icon" variant="ghost" onClick={() => setPreviewVideo(null)}>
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
