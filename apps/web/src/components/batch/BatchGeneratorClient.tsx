"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Copy,
  Cpu,
  Download,
  FileSpreadsheet,
  Layers,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ASPECT_RATIOS,
  FPS_OPTIONS,
  RESOLUTION_PRESETS,
  SAMPLE_BATCH_CSV,
  TIMER_STYLES,
  formatBytes,
  formatCountdown,
  parseBatchCsv,
  parseDurationText,
  type AspectRatio,
  type FpsOption,
  type RenderStrategy,
  type ResolutionPreset,
  type TimerStyle,
} from "@timeflow/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import type { RenderJobView } from "@/components/generator/VideoGeneratorClient";

export interface BatchTemplateOption {
  id: string;
  name: string;
  category: string;
  style: TimerStyle;
}

export interface BatchJobView {
  id: string;
  name: string;
  status: string;
  totalItems: number;
  completedItems: number;
  failedItems: number;
  concurrency: number;
  sourceType: string;
  createdAt: string;
  updatedAt: string;
  renderJobs: RenderJobView[];
}

interface DraftItem {
  key: string;
  title: string;
  durationText: string;
  durationSeconds: number;
  templateId: string;
  style: TimerStyle;
  resolution: ResolutionPreset;
  aspectRatio: AspectRatio;
  fps: FpsOption;
  bitrateKbps: number;
  strategy: RenderStrategy;
  showLabel: boolean;
}

interface HardwareCaps {
  cpuCores?: number;
  freeRamBytes?: number;
  recommendedConcurrency?: number;
}

function makeDraftRow(overrides: Partial<DraftItem> = {}): DraftItem {
  return {
    key: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: "5 Minute Minimal Timer",
    durationText: "5m",
    durationSeconds: 300,
    templateId: "",
    style: "MINIMAL",
    resolution: "1080p",
    aspectRatio: "16:9",
    fps: 30,
    bitrateKbps: 8000,
    strategy: "AUTO",
    showLabel: false,
    ...overrides,
  };
}

export function BatchGeneratorClient({
  templates,
  initialBatches,
}: {
  templates: BatchTemplateOption[];
  initialBatches: BatchJobView[];
}) {
  const [batches, setBatches] = useState<BatchJobView[]>(initialBatches);
  const [batchName, setBatchName] = useState("Studio Batch Production");
  const [concurrency, setConcurrency] = useState(2);
  const [sourceType, setSourceType] = useState<"MANUAL" | "CSV">("MANUAL");
  const [hwCaps, setHwCaps] = useState<HardwareCaps>({});
  const [items, setItems] = useState<DraftItem[]>(() => [
    makeDraftRow({ title: "1m Minimal Timer", durationText: "1m", durationSeconds: 60, style: "MINIMAL" }),
    makeDraftRow({ title: "5m Neon Countdown", durationText: "5m", durationSeconds: 300, style: "NEON" }),
    makeDraftRow({ title: "10m Luxury 4K Timer", durationText: "10m", durationSeconds: 600, style: "CIRCULAR", resolution: "4K", bitrateKbps: 18000 }),
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [csvErrors, setCsvErrors] = useState<string[]>([]);
  const csvInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    fetch("/api/system/capabilities")
      .then((r) => r.json())
      .then((d) => {
        if (!d.error) {
          setHwCaps(d);
          if (typeof d.recommendedConcurrency === "number") {
            setConcurrency(d.recommendedConcurrency);
          }
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const es = new EventSource("/api/batches/stream");
    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data) as { batches?: BatchJobView[] };
        if (Array.isArray(data.batches)) {
          setBatches(data.batches);
        }
      } catch {
        // ignore malformed chunk
      }
    };
    return () => es.close();
  }, []);

  function updateRow(key: string, patch: Partial<DraftItem>) {
    setItems((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function duplicateRow(row: DraftItem) {
    const clone = makeDraftRow({
      ...row,
      title: `${row.title} (Copy)`,
    });
    setItems((prev) => {
      const idx = prev.findIndex((r) => r.key === row.key);
      const next = [...prev];
      next.splice(idx + 1, 0, clone);
      return next;
    });
  }

  function removeRow(key: string) {
    setItems((prev) => (prev.length > 1 ? prev.filter((r) => r.key !== key) : prev));
  }

  function loadSection8Example() {
    setBatchName("Standard Countdown Pack (1m to 24h)");
    setSourceType("MANUAL");
    const findTpl = (name: string) =>
      templates.find((t) => t.name.toLowerCase().includes(name.toLowerCase()));

    const specs: Array<[string, string, number, string, TimerStyle, ResolutionPreset]> = [
      ["1 Minute Minimal", "1m", 60, "Pure Black", "MINIMAL", "1080p"],
      ["5 Minute Neon", "5m", 300, "Neon Blue", "NEON", "1080p"],
      ["10 Minute Luxury Gold 4K", "10m", 600, "Luxury Gold", "CIRCULAR", "4K"],
      ["25 Minute Study Pomodoro", "25m", 1500, "Pomodoro", "CIRCULAR", "1080p"],
      ["1 Hour Futuristic HUD", "1h", 3600, "Sci-Fi Interface", "FUTURISTIC", "1080p"],
      ["6 Hour Minimal", "6h", 21600, "Pure Black", "MINIMAL", "1080p"],
      ["24 Hour Minimal", "24h", 86400, "Minimal Digital Clock", "DIGITAL", "1080p"],
    ];

    setItems(
      specs.map(([title, durationText, durationSeconds, tplHint, style, resolution]) => {
        const tpl = findTpl(tplHint);
        return makeDraftRow({
          title,
          durationText,
          durationSeconds,
          templateId: tpl?.id ?? "",
          style: tpl?.style ?? style,
          resolution,
          fps: durationSeconds >= 21600 ? 24 : 30,
          bitrateKbps: resolution === "4K" ? 18000 : 8000,
        });
      })
    );
    setFeedback("Loaded 7-item countdown batch preset");
  }

  async function handleCsvUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseBatchCsv(text);
    setCsvErrors(parsed.errors);

    if (parsed.rows.length > 0) {
      setSourceType("CSV");
      setBatchName(file.name.replace(/\.csv$/i, ""));
      setItems(
        parsed.rows.map((r) => {
          const matchedTpl = r.templateName
            ? templates.find(
                (t) => t.name.toLowerCase() === r.templateName.toLowerCase()
              )
            : undefined;
          return makeDraftRow({
            title: r.title,
            durationText: formatCountdown(r.durationSeconds).formatted,
            durationSeconds: r.durationSeconds,
            templateId: matchedTpl?.id ?? "",
            style: matchedTpl?.style ?? r.style,
            resolution: r.resolution,
            aspectRatio: r.aspectRatio,
            fps: (r.fps as FpsOption) || 30,
            bitrateKbps: r.bitrateKbps,
          });
        })
      );
      setFeedback(`Imported ${parsed.rows.length} rows from CSV`);
    }
    if (csvInputRef.current) csvInputRef.current.value = "";
  }

  function downloadSampleCsv() {
    const blob = new Blob([SAMPLE_BATCH_CSV], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "timeflow-batch-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleQueueBatch(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const payload = {
        name: batchName.trim() || "Batch Production",
        sourceType,
        concurrency,
        items: items.map((r) => ({
          title: r.title.trim() || "Untitled Timer",
          durationSeconds: r.durationSeconds,
          templateId: r.templateId || null,
          style: r.style,
          resolution: r.resolution,
          aspectRatio: r.aspectRatio,
          fps: r.fps,
          bitrateKbps: r.bitrateKbps,
          strategy: r.strategy,
          showLabel: r.showLabel,
          label: "",
        })),
      };

      const res = await fetch("/api/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback(data.error ?? "Failed to queue batch");
        return;
      }

      setBatches((prev) => [data.batch, ...prev.filter((b) => b.id !== data.batch.id)]);
      setFeedback(
        `Queued batch "${data.batch.name}" (${data.batch.totalItems} jobs · ${data.queueMode})`
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleBatchAction(
    batchId: string,
    action: "PAUSE" | "RESUME" | "CANCEL_ALL" | "RETRY_FAILED"
  ) {
    const res = await fetch(`/api/batches/${batchId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      const data = await res.json();
      setBatches((prev) => prev.map((b) => (b.id === batchId ? data.batch : b)));
    }
  }

  async function handleDeleteBatch(batchId: string) {
    const res = await fetch(`/api/batches/${batchId}`, { method: "DELETE" });
    if (res.ok) {
      setBatches((prev) => prev.filter((b) => b.id !== batchId));
    }
  }

  async function handleJobAction(jobId: string, action: "CANCEL" | "RETRY") {
    await fetch(`/api/render-jobs/${jobId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Batch Video Generator
          </h1>
          <p className="text-sm text-slate-400">
            Configure multi-timer batches, import CSV schedules, and render concurrently with pause, retry, and cancel controls.
          </p>
        </div>
        {feedback && <Badge variant="accent">{feedback}</Badge>}
      </div>

      {/* Batch Builder */}
      <Card>
        <CardHeader className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-400" />
              New Batch Queue
            </CardTitle>
            <CardDescription>
              {hwCaps.cpuCores ? (
                <span className="inline-flex items-center gap-1.5">
                  <Cpu className="h-3.5 w-3.5 text-indigo-400" />
                  {hwCaps.cpuCores} CPU cores · {formatBytes(hwCaps.freeRamBytes ?? 0)} free RAM ·
                  Recommended concurrency: {hwCaps.recommendedConcurrency ?? 2}
                </span>
              ) : (
                "Add timers manually or import from CSV"
              )}
            </CardDescription>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={handleCsvUpload}
            />
            <Button size="sm" variant="outline" onClick={loadSection8Example}>
              Load 1m–24h Preset
            </Button>
            <Button size="sm" variant="outline" onClick={downloadSampleCsv}>
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Sample CSV</span>
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => csvInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Import CSV</span>
            </Button>
          </div>
        </CardHeader>

        <CardContent>
          {csvErrors.length > 0 && (
            <div className="mb-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 space-y-1">
              <p className="font-semibold">CSV Import Warnings:</p>
              {csvErrors.map((err, i) => (
                <p key={i}>{err}</p>
              ))}
            </div>
          )}

          <form onSubmit={handleQueueBatch} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2 space-y-1.5">
                <Label>Batch Name</Label>
                <Input
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  placeholder="e.g. Weekly Study Timer Pack"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Batch Concurrency (Max Workers)</Label>
                <Select
                  value={concurrency}
                  onChange={(e) => setConcurrency(Number(e.target.value))}
                >
                  {[1, 2, 3, 4, 6, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} Concurrent Render{n > 1 ? "s" : ""}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            {/* Items Table */}
            <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#090b12] text-slate-400 border-b border-white/[0.06]">
                  <tr>
                    <th className="px-3 py-2.5">Title</th>
                    <th className="px-3 py-2.5 w-28">Duration</th>
                    <th className="px-3 py-2.5">Template</th>
                    <th className="px-3 py-2.5">Style</th>
                    <th className="px-3 py-2.5 w-24">Res</th>
                    <th className="px-3 py-2.5 w-24">FPS</th>
                    <th className="px-3 py-2.5 w-24 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05]">
                  {items.map((row) => (
                    <tr key={row.key} className="bg-[#0d1018]/60">
                      <td className="p-2 min-w-[180px]">
                        <Input
                          value={row.title}
                          onChange={(e) => updateRow(row.key, { title: e.target.value })}
                          className="h-8 text-xs"
                        />
                      </td>
                      <td className="p-2">
                        <Input
                          value={row.durationText}
                          onChange={(e) => {
                            const txt = e.target.value;
                            const parsed = parseDurationText(txt);
                            updateRow(row.key, {
                              durationText: txt,
                              ...(parsed ? { durationSeconds: parsed } : {}),
                            });
                          }}
                          title="e.g. 30s, 5m, 1h, 24h, or 05:00"
                          className="h-8 text-xs tabular-nums"
                        />
                      </td>
                      <td className="p-2 min-w-[150px]">
                        <Select
                          value={row.templateId}
                          onChange={(e) => {
                            const id = e.target.value;
                            const tpl = templates.find((t) => t.id === id);
                            updateRow(row.key, {
                              templateId: id,
                              ...(tpl ? { style: tpl.style } : {}),
                            });
                          }}
                          className="h-8 text-xs"
                        >
                          <option value="">Custom</option>
                          {templates.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.name}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="p-2 min-w-[140px]">
                        <Select
                          value={row.style}
                          onChange={(e) =>
                            updateRow(row.key, { style: e.target.value as TimerStyle })
                          }
                          className="h-8 text-xs"
                        >
                          {TIMER_STYLES.map((st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="p-2">
                        <Select
                          value={row.resolution}
                          onChange={(e) => {
                            const res = e.target.value as ResolutionPreset;
                            updateRow(row.key, {
                              resolution: res,
                              bitrateKbps: res === "4K" ? 18000 : res === "1440p" ? 12000 : 8000,
                            });
                          }}
                          className="h-8 text-xs"
                        >
                          {RESOLUTION_PRESETS.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="p-2">
                        <Select
                          value={row.fps}
                          onChange={(e) =>
                            updateRow(row.key, { fps: Number(e.target.value) as FpsOption })
                          }
                          className="h-8 text-xs"
                        >
                          {FPS_OPTIONS.map((f) => (
                            <option key={f} value={f}>
                              {f}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="p-2 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => duplicateRow(row)}
                            title="Duplicate row"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => removeRow(row.key)}
                            title="Remove row"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-400" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setItems((prev) => [...prev, makeDraftRow()])}
              >
                <Plus className="h-4 w-4" />
                <span>Add Timer Row</span>
              </Button>

              <Button type="submit" disabled={submitting}>
                <Layers className="h-4 w-4" />
                <span>
                  {submitting ? "Queueing Batch..." : `Queue Batch (${items.length} Videos)`}
                </span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Active & Historical Batches */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-white">
          Batch Queues ({batches.length})
        </h2>

        {batches.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center text-xs text-slate-500">
              No batch jobs queued yet.
            </CardContent>
          </Card>
        ) : (
          batches.map((batch) => {
            const pct =
              batch.totalItems > 0
                ? Math.round((batch.completedItems / batch.totalItems) * 100)
                : 0;
            const hasRunning = batch.renderJobs.some((j) => j.status === "RUNNING");
            const hasPaused = batch.renderJobs.some((j) => j.status === "PAUSED");
            const hasQueued = batch.renderJobs.some((j) => j.status === "QUEUED");
            const hasRetryable = batch.renderJobs.some(
              (j) => j.status === "FAILED" || j.status === "CANCELLED"
            );

            return (
              <Card key={batch.id}>
                <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between pb-3">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <CardTitle className="text-base">{batch.name}</CardTitle>
                      <Badge
                        variant={
                          batch.status === "COMPLETED"
                            ? "success"
                            : batch.status === "FAILED"
                            ? "danger"
                            : batch.status === "PAUSED"
                            ? "warning"
                            : "accent"
                        }
                      >
                        {batch.status}
                      </Badge>
                      <Badge variant="muted">{batch.sourceType}</Badge>
                    </div>
                    <CardDescription className="mt-1 tabular-nums">
                      {batch.completedItems}/{batch.totalItems} completed · {batch.failedItems}{" "}
                      failed · Concurrency: {batch.concurrency}
                    </CardDescription>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {hasQueued && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleBatchAction(batch.id, "PAUSE")}
                      >
                        <Pause className="h-3.5 w-3.5" />
                        <span>Pause Queued</span>
                      </Button>
                    )}
                    {hasPaused && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => handleBatchAction(batch.id, "RESUME")}
                      >
                        <Play className="h-3.5 w-3.5" />
                        <span>Resume</span>
                      </Button>
                    )}
                    {hasRetryable && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => handleBatchAction(batch.id, "RETRY_FAILED")}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Retry Failed</span>
                      </Button>
                    )}
                    {(hasQueued || hasPaused || hasRunning) && (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleBatchAction(batch.id, "CANCEL_ALL")}
                      >
                        <Square className="h-3.5 w-3.5" />
                        <span>Cancel Remaining</span>
                      </Button>
                    )}
                    {!hasRunning && (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDeleteBatch(batch.id)}
                        title="Delete batch"
                      >
                        <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-400" />
                      </Button>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/5">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="space-y-2">
                    {batch.renderJobs.map((job) => (
                      <div
                        key={job.id}
                        className="flex flex-col gap-2 rounded-xl border border-white/[0.06] bg-[#090b12] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-xs font-medium text-white">
                              {job.timerName}
                            </span>
                            <Badge variant="muted">{job.strategy}</Badge>
                            <Badge
                              variant={
                                job.status === "COMPLETED"
                                  ? "success"
                                  : job.status === "FAILED"
                                  ? "danger"
                                  : job.status === "PAUSED"
                                  ? "warning"
                                  : "accent"
                              }
                            >
                              {job.status}
                            </Badge>
                          </div>
                          <div className="mt-1 flex items-center gap-3 text-[11px] text-slate-400 tabular-nums">
                            <span>
                              {formatCountdown(job.durationSeconds).formatted} · {job.resolution} @{" "}
                              {job.fps} FPS
                            </span>
                            <span>{job.progress.toFixed(0)}%</span>
                            {job.errorMessage && (
                              <span className="text-red-400 truncate max-w-xs">
                                {job.errorMessage}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {(job.status === "QUEUED" || job.status === "RUNNING") && (
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => handleJobAction(job.id, "CANCEL")}
                            >
                              Cancel
                            </Button>
                          )}
                          {(job.status === "FAILED" || job.status === "CANCELLED") && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => handleJobAction(job.id, "RETRY")}
                            >
                              Retry
                            </Button>
                          )}
                          {job.video && (
                            <a
                              href={`/api/videos/${job.video.id}/download?download=1`}
                              className="inline-flex h-8 items-center gap-1 rounded-lg bg-indigo-600 px-2.5 text-xs font-medium text-white hover:bg-indigo-500"
                            >
                              <Download className="h-3 w-3" />
                              <span>MP4</span>
                            </a>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
