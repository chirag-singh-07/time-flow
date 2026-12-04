"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Expand,
  Pause,
  Play,
  RotateCcw,
  Save,
  Shrink,
  Trash2,
  Volume2,
} from "lucide-react";
import {
  ASPECT_RATIOS,
  AUDIO_MODES,
  DEFAULT_TIMER_CUSTOMIZATION,
  DURATION_PRESETS,
  FPS_OPTIONS,
  RESOLUTION_PRESETS,
  TIMER_STYLES,
  TIMER_STYLE_LABELS,
  computeTotalFrames,
  formatCountdown,
  getRenderDimensions,
  type AspectRatio,
  type AudioMode,
  type AudioSettings,
  type FpsOption,
  type ResolutionPreset,
  type TimerCustomization,
  type TimerStyle,
} from "@timeflow/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { TimerCanvas } from "@/components/timer/TimerCanvas";

export interface SavedTimerRecord {
  id: string;
  name: string;
  description: string;
  durationSeconds: number;
  style: TimerStyle;
  resolution: ResolutionPreset;
  aspectRatio: AspectRatio;
  fps: number;
  customization: TimerCustomization;
  audioSettings: AudioSettings;
  templateId: string | null;
  updatedAt: string;
}

export interface TemplateRecord {
  id: string;
  name: string;
  description: string;
  category: string;
  style: TimerStyle;
  customization: TimerCustomization;
  isSystem: boolean;
}

export function TimerStudioClient({
  initialTimers,
  templates,
}: {
  initialTimers: SavedTimerRecord[];
  templates: TemplateRecord[];
}) {
  const [savedTimers, setSavedTimers] = useState<SavedTimerRecord[]>(initialTimers);
  const [activeTimerId, setActiveTimerId] = useState<string | null>(
    initialTimers[0]?.id ?? null
  );
  const [name, setName] = useState(initialTimers[0]?.name ?? "10m Focus Countdown");
  const [durationSeconds, setDurationSeconds] = useState(
    initialTimers[0]?.durationSeconds ?? 600
  );
  const [style, setStyle] = useState<TimerStyle>(initialTimers[0]?.style ?? "CIRCULAR");
  const [resolution, setResolution] = useState<ResolutionPreset>(
    initialTimers[0]?.resolution ?? "1080p"
  );
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(
    initialTimers[0]?.aspectRatio ?? "16:9"
  );
  const [fps, setFps] = useState<FpsOption>(
    (initialTimers[0]?.fps as FpsOption) ?? 30
  );
  const [customization, setCustomization] = useState<TimerCustomization>(
    initialTimers[0]?.customization ?? DEFAULT_TIMER_CUSTOMIZATION
  );
  const [audioSettings, setAudioSettings] = useState<AudioSettings>(
    initialTimers[0]?.audioSettings ?? {
      mode: "NONE",
      volume: 0.7,
      fadeInSeconds: 1,
      fadeOutSeconds: 2,
      bellAtEnd: true,
    }
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<string | null>(
    initialTimers[0]?.templateId ?? null
  );

  // Playback state (deterministic frame clock)
  const [playing, setPlaying] = useState(false);
  const [frameIndex, setFrameIndex] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);

  const totalFrames = useMemo(
    () => computeTotalFrames(durationSeconds, fps),
    [durationSeconds, fps]
  );

  const dimensions = useMemo(
    () => getRenderDimensions(resolution, aspectRatio),
    [resolution, aspectRatio]
  );

  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    let lastTs = performance.now();
    let accFrames = 0;

    const tick = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      accFrames += dt * fps;
      if (accFrames >= 1) {
        const step = Math.floor(accFrames);
        accFrames -= step;
        setFrameIndex((prev) => {
          const next = prev + step;
          if (next >= totalFrames) {
            setPlaying(false);
            return totalFrames;
          }
          return next;
        });
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing, fps, totalFrames]);

  function loadTimerIntoEditor(timer: SavedTimerRecord) {
    setPlaying(false);
    setFrameIndex(0);
    setActiveTimerId(timer.id);
    setName(timer.name);
    setDurationSeconds(timer.durationSeconds);
    setStyle(timer.style);
    setResolution(timer.resolution);
    setAspectRatio(timer.aspectRatio);
    setFps((timer.fps as FpsOption) || 30);
    setCustomization({ ...DEFAULT_TIMER_CUSTOMIZATION, ...timer.customization });
    setAudioSettings(timer.audioSettings);
    setSelectedTemplateId(timer.templateId);
    setStatusMessage(`Loaded "${timer.name}"`);
  }

  function applyTemplate(template: TemplateRecord) {
    setSelectedTemplateId(template.id);
    setStyle(template.style);
    setCustomization({ ...DEFAULT_TIMER_CUSTOMIZATION, ...template.customization });
    setStatusMessage(`Applied template "${template.name}"`);
  }

  function updateCustom<K extends keyof TimerCustomization>(
    key: K,
    value: TimerCustomization[K]
  ) {
    setCustomization((prev) => ({ ...prev, [key]: value }));
  }

  function updateDurationParts(hours: number, minutes: number, seconds: number) {
    const clamped = Math.max(
      1,
      Math.min(172800, hours * 3600 + minutes * 60 + seconds)
    );
    setDurationSeconds(clamped);
    setFrameIndex(0);
  }

  async function toggleFullscreen() {
    if (!previewContainerRef.current) return;
    if (!document.fullscreenElement) {
      await previewContainerRef.current.requestFullscreen();
      setIsFullscreen(true);
    } else {
      await document.exitFullscreen();
      setIsFullscreen(false);
    }
  }

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  async function handleSave(asNew = false) {
    setSaving(true);
    setStatusMessage(null);
    try {
      const payload = {
        name: name.trim() || "Untitled Timer",
        description: `${formatCountdown(durationSeconds).formatted} · ${style}`,
        durationSeconds,
        style,
        resolution,
        aspectRatio,
        fps,
        customization,
        audioSettings,
        templateId: selectedTemplateId,
      };

      const isUpdate = Boolean(activeTimerId && !asNew);
      const res = await fetch(
        isUpdate ? `/api/timers/${activeTimerId}` : "/api/timers",
        {
          method: isUpdate ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        setStatusMessage(data.error ?? "Failed to save configuration");
        return;
      }

      const saved = data.timer as SavedTimerRecord;
      setActiveTimerId(saved.id);
      setSavedTimers((prev) => {
        const exists = prev.some((t) => t.id === saved.id);
        if (exists) {
          return prev.map((t) => (t.id === saved.id ? saved : t));
        }
        return [saved, ...prev];
      });
      setStatusMessage(
        isUpdate ? `Updated "${saved.name}" in PostgreSQL` : `Saved "${saved.name}" to PostgreSQL`
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    const res = await fetch(`/api/timers/${id}`, { method: "DELETE" });
    if (!res.ok) return;
    setSavedTimers((prev) => prev.filter((t) => t.id !== id));
    if (activeTimerId === id) {
      setActiveTimerId(null);
    }
    setStatusMessage("Deleted timer configuration");
  }

  const hrs = Math.floor(durationSeconds / 3600);
  const mins = Math.floor((durationSeconds % 3600) / 60);
  const secs = durationSeconds % 60;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Timer Studio
          </h1>
          <p className="text-sm text-slate-400">
            Design deterministic countdown timers with live preview and persist configurations to PostgreSQL.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {statusMessage && (
            <Badge variant="success">
              <Check className="h-3 w-3" />
              {statusMessage}
            </Badge>
          )}
          <Button
            variant="secondary"
            onClick={() => handleSave(true)}
            disabled={saving}
          >
            Save as New
          </Button>
          <Button onClick={() => handleSave(false)} disabled={saving}>
            <Save className="h-4 w-4" />
            <span>{saving ? "Saving..." : activeTimerId ? "Update Config" : "Save Config"}</span>
          </Button>
        </div>
      </div>

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left: Live Preview & Saved Configurations */}
        <div className="xl:col-span-7 space-y-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <div>
                <CardTitle>Live Deterministic Preview</CardTitle>
                <CardDescription>
                  {dimensions.width} × {dimensions.height} · {fps} FPS ·{" "}
                  {totalFrames.toLocaleString()} total frames
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setPlaying((p) => !p)}
                >
                  {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  <span>{playing ? "Pause" : "Play"}</span>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setPlaying(false);
                    setFrameIndex(0);
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </Button>
                <Button size="icon" variant="outline" onClick={toggleFullscreen} title="Fullscreen preview">
                  {isFullscreen ? (
                    <Shrink className="h-3.5 w-3.5" />
                  ) : (
                    <Expand className="h-3.5 w-3.5" />
                  )}
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              <div
                ref={previewContainerRef}
                className="rounded-2xl bg-[#05060a] p-3 border border-white/[0.06]"
              >
                <TimerCanvas
                  durationSeconds={durationSeconds}
                  frameIndex={frameIndex}
                  fps={fps}
                  style={style}
                  aspectRatio={aspectRatio}
                  customization={customization}
                />
              </div>

              {/* Timeline scrubber */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] text-slate-400 tabular-nums">
                  <span>Frame {frameIndex.toLocaleString()}</span>
                  <span>{totalFrames.toLocaleString()} frames</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={totalFrames}
                  value={frameIndex}
                  onChange={(e) => {
                    setPlaying(false);
                    setFrameIndex(Number(e.target.value));
                  }}
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>
            </CardContent>
          </Card>

          {/* Template Quick Presets */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Design Templates</CardTitle>
              <CardDescription>Apply a studio preset as your starting look</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {templates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                      selectedTemplateId === tpl.id
                        ? "border-indigo-500/60 bg-indigo-500/10"
                        : "border-white/10 bg-[#090b12] hover:border-white/20"
                    }`}
                  >
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-400">
                      {tpl.category}
                    </div>
                    <div className="mt-1 text-xs font-medium text-white truncate">
                      {tpl.name}
                    </div>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Saved Timer Configurations */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Saved Configurations ({savedTimers.length})</CardTitle>
              <CardDescription>Stored in PostgreSQL for rendering and batch jobs</CardDescription>
            </CardHeader>
            <CardContent>
              {savedTimers.length === 0 ? (
                <p className="text-xs text-slate-500">No saved timer configurations yet.</p>
              ) : (
                <div className="space-y-2">
                  {savedTimers.map((timer) => (
                    <div
                      key={timer.id}
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 transition-colors ${
                        activeTimerId === timer.id
                          ? "border-indigo-500/50 bg-indigo-500/10"
                          : "border-white/[0.06] bg-[#090b12]"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => loadTimerIntoEditor(timer)}
                        className="flex-1 text-left cursor-pointer"
                      >
                        <div className="text-xs font-medium text-white">{timer.name}</div>
                        <div className="text-[11px] text-slate-400 tabular-nums">
                          {formatCountdown(timer.durationSeconds).formatted} · {timer.style} ·{" "}
                          {timer.resolution} ({timer.aspectRatio}) @ {timer.fps} FPS
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(timer.id)}
                        className="ml-3 rounded-lg p-1.5 text-slate-400 hover:bg-red-500/15 hover:text-red-300 cursor-pointer"
                        title="Delete configuration"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Inspector Controls */}
        <div className="xl:col-span-5 space-y-5">
          {/* General & Duration */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Configuration & Duration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="timer-name">Configuration Name</Label>
                <Input
                  id="timer-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., 25m Deep Work Focus"
                />
              </div>

              <div className="space-y-1.5">
                <Label>Quick Duration Presets</Label>
                <div className="flex flex-wrap gap-1.5">
                  {DURATION_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setDurationSeconds(preset.seconds);
                        setFrameIndex(0);
                      }}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        durationSeconds === preset.seconds
                          ? "border-indigo-500 bg-indigo-500/20 text-indigo-200"
                          : "border-white/10 bg-[#090b12] text-slate-300 hover:border-white/25"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor="dur-h">Hours</Label>
                  <Input
                    id="dur-h"
                    type="number"
                    min={0}
                    max={48}
                    value={hrs}
                    onChange={(e) =>
                      updateDurationParts(Number(e.target.value) || 0, mins, secs)
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="dur-m">Minutes</Label>
                  <Input
                    id="dur-m"
                    type="number"
                    min={0}
                    max={59}
                    value={mins}
                    onChange={(e) =>
                      updateDurationParts(hrs, Number(e.target.value) || 0, secs)
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="dur-s">Seconds</Label>
                  <Input
                    id="dur-s"
                    type="number"
                    min={0}
                    max={59}
                    value={secs}
                    onChange={(e) =>
                      updateDurationParts(hrs, mins, Number(e.target.value) || 0)
                    }
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Style & Output Format */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Display Style & Video Format</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="timer-style">Timer Display Style (10 Styles)</Label>
                <Select
                  id="timer-style"
                  value={style}
                  onChange={(e) => setStyle(e.target.value as TimerStyle)}
                >
                  {TIMER_STYLES.map((st) => (
                    <option key={st} value={st}>
                      {TIMER_STYLE_LABELS[st].label}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="space-y-1">
                  <Label htmlFor="res">Resolution</Label>
                  <Select
                    id="res"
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
                  <Label htmlFor="aspect">Aspect</Label>
                  <Select
                    id="aspect"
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
                  <Label htmlFor="fps">Frame Rate</Label>
                  <Select
                    id="fps"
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
            </CardContent>
          </Card>

          {/* Appearance Customization */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle>Appearance & Typography</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="label-text">Header Label</Label>
                  <Input
                    id="label-text"
                    value={customization.label}
                    onChange={(e) => updateCustom("label", e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="font-family">Font Family</Label>
                  <Select
                    id="font-family"
                    value={customization.fontFamily}
                    onChange={(e) => updateCustom("fontFamily", e.target.value)}
                  >
                    <option value="JetBrains Mono">JetBrains Mono</option>
                    <option value="Inter">Inter</option>
                    <option value="Space Grotesk">Space Grotesk</option>
                    <option value="ui-monospace">System Mono</option>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="text-color">Text Color</Label>
                  <Input
                    id="text-color"
                    type="color"
                    value={customization.textColor}
                    onChange={(e) => updateCustom("textColor", e.target.value)}
                    className="h-10 p-1 cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="accent-color">Accent Color</Label>
                  <Input
                    id="accent-color"
                    type="color"
                    value={customization.accentColor}
                    onChange={(e) => updateCustom("accentColor", e.target.value)}
                    className="h-10 p-1 cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="bg-type">Background Type</Label>
                  <Select
                    id="bg-type"
                    value={customization.backgroundType}
                    onChange={(e) =>
                      updateCustom(
                        "backgroundType",
                        e.target.value as TimerCustomization["backgroundType"]
                      )
                    }
                  >
                    <option value="SOLID">Solid Color</option>
                    <option value="GRADIENT">Gradient</option>
                    <option value="IMAGE">Image URL</option>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="alignment">Alignment</Label>
                  <Select
                    id="alignment"
                    value={customization.alignment}
                    onChange={(e) =>
                      updateCustom(
                        "alignment",
                        e.target.value as TimerCustomization["alignment"]
                      )
                    }
                  >
                    <option value="CENTER">Center</option>
                    <option value="TOP">Top</option>
                    <option value="BOTTOM">Bottom</option>
                    <option value="LEFT">Left</option>
                    <option value="RIGHT">Right</option>
                  </Select>
                </div>
              </div>

              {customization.backgroundType === "GRADIENT" ? (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label htmlFor="grad-from">Gradient Start</Label>
                    <Input
                      id="grad-from"
                      type="color"
                      value={customization.gradientFrom}
                      onChange={(e) => updateCustom("gradientFrom", e.target.value)}
                      className="h-10 p-1 cursor-pointer"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="grad-to">Gradient End</Label>
                    <Input
                      id="grad-to"
                      type="color"
                      value={customization.gradientTo}
                      onChange={(e) => updateCustom("gradientTo", e.target.value)}
                      className="h-10 p-1 cursor-pointer"
                    />
                  </div>
                </div>
              ) : customization.backgroundType === "IMAGE" ? (
                <div className="space-y-1">
                  <Label htmlFor="bg-url">Background Image URL</Label>
                  <Input
                    id="bg-url"
                    value={customization.backgroundImageUrl}
                    onChange={(e) => updateCustom("backgroundImageUrl", e.target.value)}
                    placeholder="https://..."
                  />
                </div>
              ) : (
                <div className="space-y-1">
                  <Label htmlFor="bg-color">Background Color</Label>
                  <Input
                    id="bg-color"
                    type="color"
                    value={customization.backgroundColor}
                    onChange={(e) => updateCustom("backgroundColor", e.target.value)}
                    className="h-10 p-1 cursor-pointer"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <Label>Font Size ({customization.fontSize}px)</Label>
                  <input
                    type="range"
                    min={48}
                    max={220}
                    value={customization.fontSize}
                    onChange={(e) => updateCustom("fontSize", Number(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Glow ({customization.glowIntensity}%)</Label>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={customization.glowIntensity}
                    onChange={(e) => updateCustom("glowIntensity", Number(e.target.value))}
                    className="w-full accent-indigo-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <Label htmlFor="show-bar">Show Linear Progress Bar</Label>
                <Switch
                  id="show-bar"
                  checked={customization.showProgressBar}
                  onCheckedChange={(v) => updateCustom("showProgressBar", v)}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="show-telemetry">Show Frame Telemetry</Label>
                <Switch
                  id="show-telemetry"
                  checked={customization.showDateTime}
                  onCheckedChange={(v) => updateCustom("showDateTime", v)}
                />
              </div>
            </CardContent>
          </Card>

          {/* Audio Settings */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-indigo-400" />
                Audio Settings
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="audio-mode">Audio Track</Label>
                <Select
                  id="audio-mode"
                  value={audioSettings.mode}
                  onChange={(e) =>
                    setAudioSettings((prev) => ({
                      ...prev,
                      mode: e.target.value as AudioMode,
                    }))
                  }
                >
                  {AUDIO_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m.replace(/_/g, " ")}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="bell-end">Bell Sound on Completion</Label>
                <Switch
                  id="bell-end"
                  checked={audioSettings.bellAtEnd}
                  onCheckedChange={(v) =>
                    setAudioSettings((prev) => ({ ...prev, bellAtEnd: v }))
                  }
                />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
