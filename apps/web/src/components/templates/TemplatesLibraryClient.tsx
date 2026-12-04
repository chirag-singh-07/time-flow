"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Palette, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import {
  DEFAULT_TIMER_CUSTOMIZATION,
  TEMPLATE_CATEGORIES,
  TIMER_STYLES,
  TIMER_STYLE_LABELS,
  type TemplateCategory,
  type TimerCustomization,
  type TimerStyle,
} from "@timeflow/shared";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { TimerCanvas } from "@/components/timer/TimerCanvas";
import type { TemplateRecord } from "@/components/timer/TimerStudioClient";

export function TemplatesLibraryClient({
  initialTemplates,
}: {
  initialTemplates: TemplateRecord[];
}) {
  const router = useRouter();
  const [templates, setTemplates] = useState<TemplateRecord[]>(initialTemplates);
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [search, setSearch] = useState("");
  const [showCreate, setShowCreate] = useState(false);

  // Quick custom template form
  const [newName, setNewName] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCategory, setNewCategory] = useState<TemplateCategory>("MINIMAL");
  const [newStyle, setNewStyle] = useState<TimerStyle>("CIRCULAR");
  const [newAccent, setNewAccent] = useState("#6366F1");
  const [newBg, setNewBg] = useState("#090B14");
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (selectedCategory === "CUSTOM" && tpl.isSystem) return false;
      if (
        selectedCategory !== "ALL" &&
        selectedCategory !== "CUSTOM" &&
        tpl.category !== selectedCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.style.toLowerCase().includes(q)
      );
    });
  }, [templates, selectedCategory, search]);

  async function handleCreateTemplate(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setCreating(true);
    try {
      const customization: TimerCustomization = {
        ...DEFAULT_TIMER_CUSTOMIZATION,
        accentColor: newAccent,
        backgroundType: "SOLID",
        backgroundColor: newBg,
        label: newName.toUpperCase() || "CUSTOM TIMER",
      };

      const res = await fetch("/api/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          description: newDesc,
          category: newCategory,
          style: newStyle,
          customization,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error ?? "Failed to create template");
        return;
      }
      setTemplates((prev) => [data.template, ...prev]);
      setNewName("");
      setNewDesc("");
      setShowCreate(false);
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteTemplate(id: string) {
    const res = await fetch(`/api/templates/${id}`, { method: "DELETE" });
    if (res.ok) {
      setTemplates((prev) => prev.filter((t) => t.id !== id));
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Design Template Library
          </h1>
          <p className="text-sm text-slate-400">
            Browse {templates.length} studio presets across 7 categories or save your own reusable templates.
          </p>
        </div>

        <Button onClick={() => setShowCreate((v) => !v)}>
          <Plus className="h-4 w-4" />
          <span>{showCreate ? "Close Builder" : "New Custom Template"}</span>
        </Button>
      </div>

      {/* Inline Custom Template Builder */}
      {showCreate && (
        <Card className="border-indigo-500/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-indigo-400" />
              Create Custom Template
            </CardTitle>
            <CardDescription>
              Save a reusable style configuration to PostgreSQL (you can also save directly from Timer Studio).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {errorMsg && (
              <div className="mb-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {errorMsg}
              </div>
            )}
            <form onSubmit={handleCreateTemplate} className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1.5">
                <Label>Template Name</Label>
                <Input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="My Midnight Focus"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as TemplateCategory)}
                >
                  {TEMPLATE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Timer Style</Label>
                <Select
                  value={newStyle}
                  onChange={(e) => setNewStyle(e.target.value as TimerStyle)}
                >
                  {TIMER_STYLES.map((st) => (
                    <option key={st} value={st}>
                      {TIMER_STYLE_LABELS[st].label}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label>Accent</Label>
                  <Input
                    type="color"
                    value={newAccent}
                    onChange={(e) => setNewAccent(e.target.value)}
                    className="h-10 p-1 cursor-pointer"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Canvas</Label>
                  <Input
                    type="color"
                    value={newBg}
                    onChange={(e) => setNewBg(e.target.value)}
                    className="h-10 p-1 cursor-pointer"
                  />
                </div>
              </div>
              <div className="flex items-end">
                <Button type="submit" className="w-full" disabled={creating}>
                  {creating ? "Saving..." : "Save Template"}
                </Button>
              </div>
              <div className="sm:col-span-2 lg:col-span-5 space-y-1.5">
                <Label>Description</Label>
                <Input
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Optional description of when to use this template"
                />
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {["ALL", ...TEMPLATE_CATEGORIES, "CUSTOM"].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                selectedCategory === cat
                  ? "border-indigo-500 bg-indigo-500/20 text-white"
                  : "border-white/10 bg-[#0d1018] text-slate-400 hover:border-white/25 hover:text-slate-200"
              }`}
            >
              {cat === "ALL" ? "All Categories" : cat === "CUSTOM" ? "My Templates" : cat}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates or styles..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Template Grid */}
      {filtered.length === 0 ? (
        <Card>
          <CardContent className="p-10 text-center text-xs text-slate-400">
            No templates matched your filter.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((tpl) => (
            <Card
              key={tpl.id}
              className="group overflow-hidden hover:border-indigo-500/40 transition-all"
            >
              <div className="p-3 bg-[#06070c] border-b border-white/[0.06]">
                <TimerCanvas
                  durationSeconds={600}
                  frameIndex={4500}
                  fps={30}
                  style={tpl.style}
                  aspectRatio="16:9"
                  customization={tpl.customization}
                  compact
                />
              </div>

              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-white">{tpl.name}</h3>
                      {!tpl.isSystem && <Badge variant="accent">Custom</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400 line-clamp-2">
                      {tpl.description || TIMER_STYLE_LABELS[tpl.style].description}
                    </p>
                  </div>
                  <Badge variant="muted">{tpl.category}</Badge>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-white/[0.06]">
                  <span className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <Palette className="h-3.5 w-3.5 text-indigo-400" />
                    {TIMER_STYLE_LABELS[tpl.style].label}
                  </span>

                  <div className="flex items-center gap-1.5">
                    {!tpl.isSystem && (
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDeleteTemplate(tpl.id)}
                        title="Delete custom template"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-400" />
                      </Button>
                    )}
                    <Button
                      size="sm"
                      onClick={() => router.push(`/timer-studio?templateId=${tpl.id}`)}
                    >
                      <span>Use in Studio</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
