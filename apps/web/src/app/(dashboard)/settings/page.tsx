"use client";

import React, { useEffect, useState } from "react";
import { Check, Save } from "lucide-react";
import {
  AUDIO_MODES,
  FPS_OPTIONS,
  RESOLUTION_PRESETS,
  TIMER_STYLES,
} from "@timeflow/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

interface SettingsState {
  defaultResolution: string;
  defaultFps: number;
  defaultBitrateKbps: number;
  defaultStyle: string;
  defaultAudioMode: string;
  defaultVisibility: string;
  publishingTimezone: string;
  storagePath: string;
  renderConcurrency: number;
  hasNvidiaKey?: boolean;
  hasOpenAiKey?: boolean;
  hasGeminiKey?: boolean;
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<SettingsState | null>(null);
  const [nvidiaApiKey, setNvidiaApiKey] = useState("");
  const [openAiApiKey, setOpenAiApiKey] = useState("");
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then((d) => {
        if (d.settings) setSettings(d.settings);
      });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setSavedBanner(false);
    try {
      const payload: Record<string, unknown> = { ...settings };
      if (nvidiaApiKey.trim()) payload.nvidiaApiKey = nvidiaApiKey.trim();
      if (openAiApiKey.trim()) payload.openAiApiKey = openAiApiKey.trim();
      if (geminiApiKey.trim()) payload.geminiApiKey = geminiApiKey.trim();

      const res = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings);
        setNvidiaApiKey("");
        setOpenAiApiKey("");
        setGeminiApiKey("");
        setSavedBanner(true);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">Settings</h1>
          <p className="text-sm text-slate-400">
            Configure default render presets, storage paths, concurrency, and YouTube defaults.
          </p>
        </div>
        {savedBanner && (
          <Badge variant="success">
            <Check className="h-3 w-3" />
            Settings saved
          </Badge>
        )}
      </div>

      {!settings ? (
        <Card>
          <CardContent className="p-8 text-xs text-slate-400">
            Loading application settings from PostgreSQL...
          </CardContent>
        </Card>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Rendering Defaults</CardTitle>
              <CardDescription>Applied when creating new timers or batch jobs</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Default Resolution</Label>
                <Select
                  value={settings.defaultResolution}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultResolution: e.target.value })
                  }
                >
                  {RESOLUTION_PRESETS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Default Frame Rate</Label>
                <Select
                  value={settings.defaultFps}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultFps: Number(e.target.value) })
                  }
                >
                  {FPS_OPTIONS.map((f) => (
                    <option key={f} value={f}>
                      {f} FPS
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Default Bitrate (kbps)</Label>
                <Input
                  type="number"
                  min={1000}
                  max={50000}
                  value={settings.defaultBitrateKbps}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      defaultBitrateKbps: Number(e.target.value) || 8000,
                    })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Default Timer Style</Label>
                <Select
                  value={settings.defaultStyle}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultStyle: e.target.value })
                  }
                >
                  {TIMER_STYLES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Default Audio Mode</Label>
                <Select
                  value={settings.defaultAudioMode}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultAudioMode: e.target.value })
                  }
                >
                  {AUDIO_MODES.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Worker Render Concurrency</Label>
                <Input
                  type="number"
                  min={1}
                  max={16}
                  value={settings.renderConcurrency}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      renderConcurrency: Number(e.target.value) || 2,
                    })
                  }
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Storage & Publishing</CardTitle>
              <CardDescription>Media storage path and default YouTube publication preferences</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Storage Directory</Label>
                <Input
                  value={settings.storagePath}
                  onChange={(e) =>
                    setSettings({ ...settings, storagePath: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Default YouTube Visibility</Label>
                <Select
                  value={settings.defaultVisibility}
                  onChange={(e) =>
                    setSettings({ ...settings, defaultVisibility: e.target.value })
                  }
                >
                  <option value="PRIVATE">Private</option>
                  <option value="UNLISTED">Unlisted</option>
                  <option value="PUBLIC">Public</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Publishing Timezone</Label>
                <Input
                  value={settings.publishingTimezone}
                  onChange={(e) =>
                    setSettings({ ...settings, publishingTimezone: e.target.value })
                  }
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Optional AI Metadata Keys (Encrypted at Rest)</CardTitle>
              <CardDescription>
                Keys are encrypted with AES-256-GCM in PostgreSQL and never exposed to the browser.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>
                  NVIDIA NIM API Key (Nemotron-3.5-Rerank-1B){" "}
                  {settings.hasNvidiaKey ? "(Configured)" : "(Recommended)"}
                </Label>
                <Input
                  type="password"
                  value={nvidiaApiKey}
                  onChange={(e) => setNvidiaApiKey(e.target.value)}
                  placeholder={settings.hasNvidiaKey ? "•••••••• (leave blank to keep)" : "nvapi-..."}
                />
              </div>
              <div className="space-y-1.5">
                <Label>
                  OpenAI API Key {settings.hasOpenAiKey ? "(Configured)" : "(Optional)"}
                </Label>
                <Input
                  type="password"
                  value={openAiApiKey}
                  onChange={(e) => setOpenAiApiKey(e.target.value)}
                  placeholder={settings.hasOpenAiKey ? "•••••••• (leave blank to keep)" : "sk-..."}
                />
              </div>
              <div className="space-y-1.5">
                <Label>
                  Gemini API Key {settings.hasGeminiKey ? "(Configured)" : "(Optional)"}
                </Label>
                <Input
                  type="password"
                  value={geminiApiKey}
                  onChange={(e) => setGeminiApiKey(e.target.value)}
                  placeholder={settings.hasGeminiKey ? "•••••••• (leave blank to keep)" : "AIza..."}
                />
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" />
              <span>{saving ? "Saving..." : "Save Settings"}</span>
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
