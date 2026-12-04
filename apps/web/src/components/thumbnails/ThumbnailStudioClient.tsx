"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Check, Download, Image as ImageIcon, Sparkles, Trash2 } from "lucide-react";
import {
  THUMBNAIL_TEMPLATES,
  buildThumbnailHtml,
  formatCountdown,
  formatHumanDurationLabel,
  type ThumbnailStyleConfig,
} from "@timeflow/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

export interface VideoSummary {
  id: string;
  title: string;
  durationSeconds: number;
  resolution: string;
}

export interface ThumbnailRecord {
  id: string;
  videoId: string;
  templateName: string;
  titleText: string;
  subtitleText: string | null;
  width: number;
  height: number;
  createdAt: string;
  video: VideoSummary;
}

export function ThumbnailStudioClient({
  videos,
  initialThumbnails,
  initialVideoId,
}: {
  videos: VideoSummary[];
  initialThumbnails: ThumbnailRecord[];
  initialVideoId?: string | null;
}) {
  const defaultVideo =
    (initialVideoId ? videos.find((v) => v.id === initialVideoId) : null) ?? videos[0];

  const [thumbnails, setThumbnails] = useState<ThumbnailRecord[]>(initialThumbnails);
  const [selectedVideoId, setSelectedVideoId] = useState(defaultVideo?.id ?? "");
  const [templateName, setTemplateName] = useState<string>(THUMBNAIL_TEMPLATES[0].id);
  const [titleText, setTitleText] = useState(
    defaultVideo
      ? `${formatHumanDurationLabel(defaultVideo.durationSeconds).shortUpper} TIMER`
      : "10 MINUTE TIMER"
  );
  const [subtitleText, setSubtitleText] = useState("Full Screen Silent Countdown · 1080p");
  const [styleConfig, setStyleConfig] = useState<ThumbnailStyleConfig>({
    backgroundFrom: THUMBNAIL_TEMPLATES[0].backgroundFrom,
    backgroundTo: THUMBNAIL_TEMPLATES[0].backgroundTo,
    accentColor: THUMBNAIL_TEMPLATES[0].accentColor,
    textColor: THUMBNAIL_TEMPLATES[0].textColor,
    brandText: "TIMEFLOW STUDIO",
    durationBadgeText: defaultVideo
      ? formatCountdown(defaultVideo.durationSeconds).formatted
      : "10:00",
    showDurationBadge: true,
    glowIntensity: 45,
  });
  const [generating, setGenerating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const previewHtml = useMemo(
    () =>
      buildThumbnailHtml({
        templateName,
        titleText: titleText || "COUNTDOWN TIMER",
        subtitleText,
        styleConfig,
      }),
    [templateName, titleText, subtitleText, styleConfig]
  );

  function handleSelectVideo(id: string) {
    setSelectedVideoId(id);
    const v = videos.find((vid) => vid.id === id);
    if (v) {
      setTitleText(`${formatHumanDurationLabel(v.durationSeconds).shortUpper} TIMER`);
      setSubtitleText(`Full Screen Countdown · ${v.resolution}`);
      setStyleConfig((prev) => ({
        ...prev,
        durationBadgeText: formatCountdown(v.durationSeconds).formatted,
      }));
    }
  }

  function applyTemplate(tplId: string) {
    const tpl = THUMBNAIL_TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setTemplateName(tpl.id);
    setStyleConfig((prev) => ({
      ...prev,
      backgroundFrom: tpl.backgroundFrom,
      backgroundTo: tpl.backgroundTo,
      accentColor: tpl.accentColor,
      textColor: tpl.textColor,
    }));
  }

  async function handleGenerate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedVideoId) return;
    setGenerating(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/thumbnails", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: selectedVideoId,
          templateName,
          titleText,
          subtitleText,
          styleConfig,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error ?? "Failed to generate thumbnail");
        return;
      }
      setThumbnails((prev) => [data.thumbnail, ...prev]);
      setStatusMsg("Captured 1280×720 PNG thumbnail via Playwright");
    } finally {
      setGenerating(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/thumbnails/${id}`, { method: "DELETE" });
    if (res.ok) {
      setThumbnails((prev) => prev.filter((t) => t.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Thumbnail Studio
          </h1>
          <p className="text-sm text-slate-400">
            Design 1280×720 YouTube thumbnails with live HTML/CSS preview and Playwright screenshot export.
          </p>
        </div>
        {statusMsg && (
          <Badge variant="success">
            <Check className="h-3 w-3" />
            {statusMsg}
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Live 16:9 Scaled Preview */}
        <div className="xl:col-span-7 space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Live 1280 × 720 Preview</CardTitle>
              <CardDescription>
                Exact HTML/CSS frame captured by Playwright Chromium
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="relative w-full aspect-video overflow-hidden rounded-2xl border border-white/10 bg-black">
                <iframe
                  title="Thumbnail Preview"
                  srcDoc={previewHtml}
                  sandbox=""
                  className="pointer-events-none origin-top-left border-0"
                  style={{
                    width: "1280px",
                    height: "720px",
                    transform: "scale(var(--thumb-scale, 0.52))",
                  }}
                  ref={(el) => {
                    if (!el?.parentElement) return;
                    const w = el.parentElement.clientWidth;
                    el.style.setProperty("--thumb-scale", String(w / 1280));
                  }}
                />
              </div>
            </CardContent>
          </Card>

          {/* Generated Thumbnails Gallery */}
          <Card>
            <CardHeader>
              <CardTitle>Generated Thumbnails ({thumbnails.length})</CardTitle>
              <CardDescription>Saved PNG assets ready for YouTube upload</CardDescription>
            </CardHeader>
            <CardContent>
              {thumbnails.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No generated thumbnails yet. Generate one from the editor on the right.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {thumbnails.map((thumb) => (
                    <div
                      key={thumb.id}
                      className="overflow-hidden rounded-xl border border-white/10 bg-[#090b12]"
                    >
                      <img
                        src={`/api/thumbnails/${thumb.id}/image`}
                        alt={thumb.titleText}
                        className="w-full aspect-video object-cover"
                      />
                      <div className="flex items-center justify-between p-3">
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-white">
                            {thumb.titleText}
                          </p>
                          <p className="truncate text-[11px] text-slate-400">
                            {thumb.video.title} · {thumb.width}×{thumb.height}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <a
                            href={`/api/thumbnails/${thumb.id}/image?download=1`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-300 hover:bg-white/10"
                            title="Download PNG"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </a>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => handleDelete(thumb.id)}
                            title="Delete thumbnail"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-400" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Controls */}
        <Card className="xl:col-span-5 h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ImageIcon className="h-4 w-4 text-indigo-400" />
              Thumbnail Builder
            </CardTitle>
          </CardHeader>
          <CardContent>
            {videos.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-400">
                Render a video first in{" "}
                <Link href="/generator" className="text-indigo-400 underline">
                  Video Generator
                </Link>{" "}
                to attach thumbnails.
              </div>
            ) : (
              <form onSubmit={handleGenerate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Target Video</Label>
                  <Select
                    value={selectedVideoId}
                    onChange={(e) => handleSelectVideo(e.target.value)}
                  >
                    {videos.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.title} ({formatCountdown(v.durationSeconds).formatted} · {v.resolution})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Thumbnail Template</Label>
                  <div className="grid grid-cols-2 gap-2">
                    {THUMBNAIL_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => applyTemplate(tpl.id)}
                        className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                          templateName === tpl.id
                            ? "border-indigo-500 bg-indigo-500/15 text-white"
                            : "border-white/10 bg-[#090b12] text-slate-300 hover:border-white/25"
                        }`}
                      >
                        {tpl.name}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Headline Text</Label>
                  <Input
                    required
                    value={titleText}
                    onChange={(e) => setTitleText(e.target.value)}
                    placeholder="10 MINUTE TIMER"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Subtitle</Label>
                  <Input
                    value={subtitleText}
                    onChange={(e) => setSubtitleText(e.target.value)}
                    placeholder="Full Screen Countdown · 1080p"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Brand Label</Label>
                    <Input
                      value={styleConfig.brandText}
                      onChange={(e) =>
                        setStyleConfig((p) => ({ ...p, brandText: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Duration Badge</Label>
                    <Input
                      value={styleConfig.durationBadgeText}
                      onChange={(e) =>
                        setStyleConfig((p) => ({
                          ...p,
                          durationBadgeText: e.target.value,
                        }))
                      }
                    />
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  <div className="space-y-1">
                    <Label>From</Label>
                    <Input
                      type="color"
                      value={styleConfig.backgroundFrom}
                      onChange={(e) =>
                        setStyleConfig((p) => ({ ...p, backgroundFrom: e.target.value }))
                      }
                      className="h-9 p-1 cursor-pointer"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>To</Label>
                    <Input
                      type="color"
                      value={styleConfig.backgroundTo}
                      onChange={(e) =>
                        setStyleConfig((p) => ({ ...p, backgroundTo: e.target.value }))
                      }
                      className="h-9 p-1 cursor-pointer"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Accent</Label>
                    <Input
                      type="color"
                      value={styleConfig.accentColor}
                      onChange={(e) =>
                        setStyleConfig((p) => ({ ...p, accentColor: e.target.value }))
                      }
                      className="h-9 p-1 cursor-pointer"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Text</Label>
                    <Input
                      type="color"
                      value={styleConfig.textColor}
                      onChange={(e) =>
                        setStyleConfig((p) => ({ ...p, textColor: e.target.value }))
                      }
                      className="h-9 p-1 cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <Label>Show Duration Badge</Label>
                  <Switch
                    checked={styleConfig.showDurationBadge}
                    onCheckedChange={(v) =>
                      setStyleConfig((p) => ({ ...p, showDurationBadge: v }))
                    }
                  />
                </div>

                <Button type="submit" className="w-full" disabled={generating}>
                  <Sparkles className="h-4 w-4" />
                  <span>
                    {generating
                      ? "Rendering PNG via Playwright..."
                      : "Generate 1280×720 PNG"}
                  </span>
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
