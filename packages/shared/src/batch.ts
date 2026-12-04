import { z } from "zod";
import {
  ASPECT_RATIOS,
  FPS_OPTIONS,
  RESOLUTION_PRESETS,
  TIMER_STYLES,
  type AspectRatio,
  type ResolutionPreset,
  type TimerStyle,
} from "./constants.js";
import { RENDER_STRATEGIES } from "./schemas.js";

export const batchItemInputSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(140),
  durationSeconds: z
    .number()
    .int()
    .min(1, "Duration must be at least 1 second")
    .max(172800, "Duration cannot exceed 48 hours"),
  templateId: z.string().nullable().optional(),
  style: z.enum(TIMER_STYLES).default("DIGITAL"),
  resolution: z.enum(RESOLUTION_PRESETS).default("1080p"),
  aspectRatio: z.enum(ASPECT_RATIOS).default("16:9"),
  fps: z
    .number()
    .int()
    .refine((v) => (FPS_OPTIONS as readonly number[]).includes(v), {
      message: "FPS must be 24, 30, or 60",
    })
    .default(30),
  bitrateKbps: z.number().int().min(1000).max(50000).default(8000),
  strategy: z.enum(RENDER_STRATEGIES).default("AUTO"),
  showLabel: z.boolean().default(false),
  label: z.string().max(80).default(""),
});

export type BatchItemInput = z.infer<typeof batchItemInputSchema>;

export const createBatchJobSchema = z.object({
  name: z.string().trim().min(2, "Batch name is required").max(120),
  sourceType: z.enum(["MANUAL", "CSV"]).default("MANUAL"),
  concurrency: z.number().int().min(1).max(8).default(2),
  items: z
    .array(batchItemInputSchema)
    .min(1, "At least 1 timer item is required")
    .max(100, "Batch cannot exceed 100 items"),
});

/**
 * Parses human-friendly durations like "30s", "5m", "1h", "24h", "01:30:00", "05:00", or "300".
 */
export function parseDurationText(raw: string): number | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;

  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return n >= 1 && n <= 172800 ? n : null;
  }

  const unitMatch = s.match(/^(\d+(?:\.\d+)?)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours)$/);
  if (unitMatch?.[1] && unitMatch[2]) {
    const num = Number(unitMatch[1]);
    const unit = unitMatch[2];
    const mult = unit.startsWith("h") ? 3600 : unit.startsWith("m") ? 60 : 1;
    const total = Math.round(num * mult);
    return total >= 1 && total <= 172800 ? total : null;
  }

  const colonParts = s.split(":").map((p) => Number(p));
  if (colonParts.every((n) => Number.isInteger(n) && n >= 0)) {
    if (colonParts.length === 2) {
      const [m, sec] = colonParts as [number, number];
      const total = m * 60 + sec;
      return total >= 1 && total <= 172800 ? total : null;
    }
    if (colonParts.length === 3) {
      const [h, m, sec] = colonParts as [number, number, number];
      const total = h * 3600 + m * 60 + sec;
      return total >= 1 && total <= 172800 ? total : null;
    }
  }

  return null;
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

export interface ParsedCsvBatchRow {
  title: string;
  durationSeconds: number;
  templateName: string;
  style: TimerStyle;
  resolution: ResolutionPreset;
  aspectRatio: AspectRatio;
  fps: number;
  bitrateKbps: number;
}

export interface CsvParseResult {
  rows: ParsedCsvBatchRow[];
  errors: string[];
}

export function parseBatchCsv(csvText: string): CsvParseResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { rows: [], errors: ["CSV file is empty"] };
  }

  const headerCells = splitCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const hasHeader =
    headerCells.includes("duration") ||
    headerCells.includes("title") ||
    headerCells.includes("resolution");

  const startIndex = hasHeader ? 1 : 0;
  const colIndex = (name: string, fallback: number) => {
    if (!hasHeader) return fallback;
    const idx = headerCells.indexOf(name);
    return idx >= 0 ? idx : fallback;
  };

  const rows: ParsedCsvBatchRow[] = [];
  const errors: string[] = [];

  for (let i = startIndex; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]!);
    const rowNum = i + 1;

    const title = cells[colIndex("title", 0)] || `Batch Timer #${rowNum}`;
    const rawDuration = cells[colIndex("duration", 1)] || "";
    const durationSeconds = parseDurationText(rawDuration);
    if (!durationSeconds) {
      errors.push(`Row ${rowNum}: invalid duration "${rawDuration}"`);
      continue;
    }

    const templateName = cells[colIndex("template", 2)] || "";
    const rawStyle = (cells[colIndex("style", 3)] || "DIGITAL").toUpperCase();
    const style = (TIMER_STYLES as readonly string[]).includes(rawStyle)
      ? (rawStyle as TimerStyle)
      : "DIGITAL";

    const rawRes = cells[colIndex("resolution", 4)] || "1080p";
    const normRes = rawRes.toLowerCase() === "4k" ? "4K" : rawRes;
    const resolution = (RESOLUTION_PRESETS as readonly string[]).includes(normRes)
      ? (normRes as ResolutionPreset)
      : "1080p";

    const rawAspect = cells[colIndex("aspectratio", 5)] || "16:9";
    const aspectRatio = (ASPECT_RATIOS as readonly string[]).includes(rawAspect)
      ? (rawAspect as AspectRatio)
      : "16:9";

    const rawFps = Number(cells[colIndex("fps", 6)] || 30);
    const fps = (FPS_OPTIONS as readonly number[]).includes(rawFps) ? rawFps : 30;

    const rawBitrate = Number(cells[colIndex("bitratekbps", 7)] || 8000);
    const bitrateKbps =
      Number.isFinite(rawBitrate) && rawBitrate >= 1000 && rawBitrate <= 50000
        ? Math.round(rawBitrate)
        : 8000;

    rows.push({
      title,
      durationSeconds,
      templateName,
      style,
      resolution,
      aspectRatio,
      fps,
      bitrateKbps,
    });
  }

  return { rows, errors };
}

export const SAMPLE_BATCH_CSV = [
  "title,duration,template,style,resolution,aspectRatio,fps,bitrateKbps",
  "1 Minute Minimal Timer,1m,Pure Black,MINIMAL,1080p,16:9,30,8000",
  "5 Minute Neon Countdown,5m,Neon Blue,NEON,1080p,16:9,30,8000",
  "10 Minute Luxury Gold Timer,10m,Luxury Gold,CIRCULAR,4K,16:9,30,18000",
  "25 Minute Study Pomodoro,25m,Pomodoro,CIRCULAR,1080p,16:9,30,8000",
  "1 Hour Futuristic HUD,1h,Sci-Fi Interface,FUTURISTIC,1080p,16:9,30,8000",
  "6 Hour Minimal Focus,6h,Pure Black,MINIMAL,1080p,16:9,24,6000",
  "24 Hour Minimal Marathon,24h,Minimal Digital Clock,DIGITAL,1080p,16:9,24,5000",
].join("\n");
