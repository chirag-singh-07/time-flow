"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Check, Save, Sparkles, Wand2 } from "lucide-react";
import { formatCountdown, type MetadataGenerationResult } from "@timeflow/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

export interface VideoWithMeta {
  id: string;
  title: string;
  durationSeconds: number;
  resolution: string;
  metadata: {
    title: string;
    description: string;
    tags: string[];
    hashtags: string[];
    categoryId: string;
    playlistSuggestion: string | null;
    aiGenerated: boolean;
    modelUsed: string | null;
  } | null;
}

export function MetadataStudioClient({
  videos: initialVideos,
  initialVideoId,
}: {
  videos: VideoWithMeta[];
  initialVideoId?: string | null;
}) {
  const [videos, setVideos] = useState<VideoWithMeta[]>(initialVideos);
  const firstVideo =
    (initialVideoId ? initialVideos.find((v) => v.id === initialVideoId) : null) ??
    initialVideos[0];

  const [selectedVideoId, setSelectedVideoId] = useState(firstVideo?.id ?? "");
  const [themeHint, setThemeHint] = useState("");
  const [provider, setProvider] = useState<
    "AUTO" | "NVIDIA" | "RULE_BASED" | "OPENAI" | "GEMINI"
  >("AUTO");
  const [titleSuggestions, setTitleSuggestions] = useState<string[]>([]);

  const [title, setTitle] = useState(firstVideo?.metadata?.title ?? firstVideo?.title ?? "");
  const [description, setDescription] = useState(firstVideo?.metadata?.description ?? "");
  const [tagsText, setTagsText] = useState(
    firstVideo?.metadata?.tags.join(", ") ?? "countdown timer, study timer, focus timer"
  );
  const [hashtagsText, setHashtagsText] = useState(
    firstVideo?.metadata?.hashtags.join(" ") ?? "#CountdownTimer #StudyTimer"
  );
  const [categoryId, setCategoryId] = useState(firstVideo?.metadata?.categoryId ?? "27");
  const [playlistSuggestion, setPlaylistSuggestion] = useState(
    firstVideo?.metadata?.playlistSuggestion ?? ""
  );
  const [aiMetaInfo, setAiMetaInfo] = useState<{ aiGenerated: boolean; modelUsed: string | null }>({
    aiGenerated: firstVideo?.metadata?.aiGenerated ?? false,
    modelUsed: firstVideo?.metadata?.modelUsed ?? null,
  });

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  function handleSelectVideo(id: string) {
    setSelectedVideoId(id);
    setTitleSuggestions([]);
    const v = videos.find((x) => x.id === id);
    if (v) {
      setTitle(v.metadata?.title ?? v.title);
      setDescription(v.metadata?.description ?? "");
      setTagsText(v.metadata?.tags.join(", ") ?? "");
      setHashtagsText(v.metadata?.hashtags.join(" ") ?? "");
      setCategoryId(v.metadata?.categoryId ?? "27");
      setPlaylistSuggestion(v.metadata?.playlistSuggestion ?? "");
      setAiMetaInfo({
        aiGenerated: v.metadata?.aiGenerated ?? false,
        modelUsed: v.metadata?.modelUsed ?? null,
      });
    }
  }

  async function handleGenerate() {
    if (!selectedVideoId) return;
    setGenerating(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/metadata/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: selectedVideoId,
          themeHint,
          useAi: provider !== "RULE_BASED",
          provider,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error ?? "Failed to generate metadata");
        return;
      }
      const s = data.suggestions as MetadataGenerationResult;
      setTitleSuggestions(s.titleSuggestions);
      setTitle(s.title);
      setDescription(s.description);
      setTagsText(s.tags.join(", "));
      setHashtagsText(s.hashtags.join(" "));
      setCategoryId(s.categoryId);
      setPlaylistSuggestion(s.playlistSuggestion);
      setAiMetaInfo({ aiGenerated: s.aiGenerated, modelUsed: s.modelUsed });
      setStatusMsg(`Generated suggestions via ${s.modelUsed}`);
    } finally {
      setGenerating(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedVideoId) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const tags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const hashtags = hashtagsText
        .split(/\s+/)
        .map((h) => h.trim())
        .filter(Boolean);

      const res = await fetch("/api/metadata", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          videoId: selectedVideoId,
          title,
          description,
          tags,
          hashtags,
          categoryId,
          playlistSuggestion: playlistSuggestion || null,
          aiGenerated: aiMetaInfo.aiGenerated,
          modelUsed: aiMetaInfo.modelUsed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusMsg(data.error ?? "Failed to save metadata");
        return;
      }
      setVideos((prev) =>
        prev.map((v) =>
          v.id === selectedVideoId ? { ...v, metadata: data.metadata } : v
        )
      );
      setStatusMsg("Saved YouTube metadata to PostgreSQL");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            AI Metadata Studio
          </h1>
          <p className="text-sm text-slate-400">
            Generate natural SEO titles, descriptions, tags, hashtags, and playlist suggestions using optional AI or rule-based templates.
          </p>
        </div>
        {statusMsg && (
          <Badge variant="success">
            <Check className="h-3 w-3" />
            {statusMsg}
          </Badge>
        )}
      </div>

      {videos.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-xs text-slate-400">
            No rendered videos available yet. Generate a video in{" "}
            <Link href="/generator" className="text-indigo-400 underline">
              Video Generator
            </Link>
            .
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Generator Controls */}
          <Card className="xl:col-span-4 h-fit">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-indigo-400" />
                Metadata Generator
              </CardTitle>
              <CardDescription>
                Configure optional OpenAI/Gemini keys in Settings or use built-in SEO rules.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label>Target Video</Label>
                <Select
                  value={selectedVideoId}
                  onChange={(e) => handleSelectVideo(e.target.value)}
                >
                  {videos.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.title} ({formatCountdown(v.durationSeconds).formatted})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Activity / Theme Hint (Optional)</Label>
                <Input
                  value={themeHint}
                  onChange={(e) => setThemeHint(e.target.value)}
                  placeholder="e.g. Deep Work Study, HIIT, Exam"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Generation Mode</Label>
                <Select
                  value={provider}
                  onChange={(e) => setProvider(e.target.value as typeof provider)}
                >
                  <option value="AUTO">Auto (NVIDIA Nemotron / AI if configured, else Rule-Based)</option>
                  <option value="NVIDIA">NVIDIA NIM (nvidia/nemotron-3.5-rerank-1b)</option>
                  <option value="RULE_BASED">Built-in Rule-Based SEO</option>
                  <option value="OPENAI">OpenAI (gpt-4o-mini)</option>
                  <option value="GEMINI">Google Gemini (gemini-2.0-flash)</option>
                </Select>
              </div>

              <Button
                type="button"
                className="w-full"
                onClick={handleGenerate}
                disabled={generating}
              >
                <Wand2 className="h-4 w-4" />
                <span>{generating ? "Generating..." : "Generate Suggestions"}</span>
              </Button>

              {titleSuggestions.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                  <Label>Click a Title Suggestion</Label>
                  <div className="space-y-1.5">
                    {titleSuggestions.map((sug, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setTitle(sug)}
                        className="w-full rounded-xl border border-white/10 bg-[#090b12] px-3 py-2 text-left text-xs text-slate-200 hover:border-indigo-500/50 cursor-pointer"
                      >
                        {sug}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Editable Metadata Form */}
          <Card className="xl:col-span-8">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>YouTube Metadata Editor</CardTitle>
                <CardDescription>
                  Review and customize metadata before uploading to YouTube
                </CardDescription>
              </div>
              {aiMetaInfo.modelUsed && (
                <Badge variant="muted">{aiMetaInfo.modelUsed}</Badge>
              )}
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSave} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>Video Title (Max 100 chars)</Label>
                  <Input
                    required
                    maxLength={100}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Description</Label>
                  <textarea
                    rows={7}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#090b12] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500/70 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Tags (Comma-separated)</Label>
                    <Input
                      value={tagsText}
                      onChange={(e) => setTagsText(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Hashtags</Label>
                    <Input
                      value={hashtagsText}
                      onChange={(e) => setHashtagsText(e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>YouTube Category</Label>
                    <Select
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                    >
                      <option value="27">Education (27)</option>
                      <option value="22">People & Blogs (22)</option>
                      <option value="24">Entertainment (24)</option>
                      <option value="17">Sports / Fitness (17)</option>
                      <option value="28">Science & Tech (28)</option>
                      <option value="10">Music (10)</option>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Suggested Playlist</Label>
                    <Input
                      value={playlistSuggestion}
                      onChange={(e) => setPlaylistSuggestion(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <Button type="submit" disabled={saving}>
                    <Save className="h-4 w-4" />
                    <span>{saving ? "Saving..." : "Save Metadata"}</span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
