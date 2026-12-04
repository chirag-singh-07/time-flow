import { z } from "zod";
import { formatCountdown } from "./time.js";

export const THUMBNAIL_TEMPLATES = [
  {
    id: "modern-bold",
    name: "Modern Bold",
    description: "High-contrast dark indigo studio with crisp geometric badge",
    backgroundFrom: "#090B14",
    backgroundTo: "#181E3A",
    accentColor: "#6366F1",
    textColor: "#FFFFFF",
  },
  {
    id: "neon-glow",
    name: "Neon Cyber Glow",
    description: "Electric blue luminous frame for tech and gaming countdowns",
    backgroundFrom: "#040814",
    backgroundTo: "#0C1E3E",
    accentColor: "#38BDF8",
    textColor: "#F0F9FF",
  },
  {
    id: "minimal-clean",
    name: "Minimal Pure Black",
    description: "Clean obsidian minimalism with bold white headline",
    backgroundFrom: "#050507",
    backgroundTo: "#111217",
    accentColor: "#A1A1AA",
    textColor: "#FAFAFA",
  },
  {
    id: "study-focus",
    name: "Study & Deep Work",
    description: "Calm violet-emerald focus card built for Pomodoro sessions",
    backgroundFrom: "#080C18",
    backgroundTo: "#162040",
    accentColor: "#34D399",
    textColor: "#F8FAFC",
  },
  {
    id: "cinematic-premiere",
    name: "Cinematic Premiere",
    description: "Dramatic crimson broadcast card with widescreen bars",
    backgroundFrom: "#0C0406",
    backgroundTo: "#2B0912",
    accentColor: "#EF4444",
    textColor: "#FFFFFF",
  },
  {
    id: "luxury-gold",
    name: "Luxury Gold",
    description: "Executive charcoal and champagne gold editorial framing",
    backgroundFrom: "#0B0A07",
    backgroundTo: "#211A0B",
    accentColor: "#F59E0B",
    textColor: "#FEF3C7",
  },
] as const;

export const thumbnailStyleConfigSchema = z.object({
  backgroundFrom: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#090B14"),
  backgroundTo: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#181E3A"),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#6366F1"),
  textColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#FFFFFF"),
  brandText: z.string().max(40).default("TIMEFLOW STUDIO"),
  durationBadgeText: z.string().max(32).default("10:00"),
  showDurationBadge: z.boolean().default(true),
  glowIntensity: z.number().int().min(0).max(100).default(45),
});

export type ThumbnailStyleConfig = z.infer<typeof thumbnailStyleConfigSchema>;

export const generateThumbnailSchema = z.object({
  videoId: z.string().min(1, "Video ID is required"),
  templateName: z.string().min(1).max(60).default("modern-bold"),
  titleText: z.string().trim().min(1, "Thumbnail headline is required").max(80),
  subtitleText: z.string().trim().max(100).optional().default(""),
  styleConfig: thumbnailStyleConfigSchema,
});

export const generateMetadataRequestSchema = z.object({
  videoId: z.string().min(1, "Video ID is required"),
  themeHint: z.string().trim().max(120).optional().default(""),
  useAi: z.boolean().default(false),
  provider: z
    .enum(["AUTO", "NVIDIA", "OPENAI", "GEMINI", "RULE_BASED"])
    .default("AUTO"),
});

export const saveMetadataSchema = z.object({
  videoId: z.string().min(1, "Video ID is required"),
  title: z.string().trim().min(3, "Title is required").max(100),
  description: z.string().trim().max(5000).default(""),
  tags: z.array(z.string().trim().min(1).max(40)).max(30).default([]),
  hashtags: z.array(z.string().trim().min(1).max(40)).max(15).default([]),
  categoryId: z.string().trim().min(1).max(10).default("22"),
  playlistSuggestion: z.string().trim().max(120).nullable().optional(),
  aiGenerated: z.boolean().default(false),
  modelUsed: z.string().max(60).nullable().optional(),
});

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Generates deterministic 1280x720 HTML/CSS markup for both live preview
 * and Playwright Chromium screenshot capture.
 */
export function buildThumbnailHtml(input: {
  templateName: string;
  titleText: string;
  subtitleText?: string;
  styleConfig: ThumbnailStyleConfig;
}): string {
  const { templateName, titleText, subtitleText, styleConfig } = input;
  const glowPx = Math.round(styleConfig.glowIntensity * 0.9);
  const isCinematic = templateName === "cinematic-premiere";
  const isMinimal = templateName === "minimal-clean";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1280px;
    height: 720px;
    overflow: hidden;
    font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
    background: linear-gradient(135deg, ${styleConfig.backgroundFrom} 0%, ${styleConfig.backgroundTo} 100%);
    color: ${styleConfig.textColor};
  }
  .canvas {
    position: relative;
    width: 1280px;
    height: 720px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 56px 72px;
    text-align: center;
  }
  .halo {
    position: absolute;
    inset: 0;
    background: radial-gradient(circle at center, ${styleConfig.accentColor}38 0%, transparent 64%);
    pointer-events: none;
  }
  .frame {
    position: absolute;
    inset: 28px;
    border-radius: 28px;
    border: 2px solid ${styleConfig.accentColor}44;
    pointer-events: none;
  }
  .letterbox-top, .letterbox-bottom {
    position: absolute;
    left: 0; right: 0;
    height: 54px;
    background: rgba(0,0,0,0.88);
  }
  .letterbox-top { top: 0; }
  .letterbox-bottom { bottom: 0; }
  .brand {
    position: relative;
    z-index: 2;
    font-size: 22px;
    font-weight: 700;
    letter-spacing: 0.28em;
    color: ${styleConfig.accentColor};
    margin-bottom: 24px;
    text-transform: uppercase;
  }
  .badge {
    position: relative;
    z-index: 2;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 14px 40px;
    border-radius: 999px;
    background: ${styleConfig.accentColor}24;
    border: 2px solid ${styleConfig.accentColor};
    color: ${styleConfig.textColor};
    font-family: "Cascadia Mono", "Consolas", ui-monospace, monospace;
    font-size: 56px;
    font-weight: 800;
    letter-spacing: 0.04em;
    margin-bottom: 28px;
    box-shadow: 0 0 ${glowPx}px ${styleConfig.accentColor}66;
  }
  .headline {
    position: relative;
    z-index: 2;
    font-size: 86px;
    font-weight: 900;
    line-height: 1.04;
    letter-spacing: -0.02em;
    text-transform: uppercase;
    max-width: 1120px;
    text-shadow: 0 8px 32px rgba(0,0,0,0.75)${glowPx > 0 && !isMinimal ? `, 0 0 ${Math.round(glowPx * 0.6)}px ${styleConfig.accentColor}88` : ""};
  }
  .subtitle {
    position: relative;
    z-index: 2;
    margin-top: 22px;
    font-size: 30px;
    font-weight: 500;
    color: ${styleConfig.textColor}CC;
    letter-spacing: 0.04em;
  }
</style>
</head>
<body>
  <div class="canvas">
    ${!isMinimal ? '<div class="halo"></div><div class="frame"></div>' : ""}
    ${isCinematic ? '<div class="letterbox-top"></div><div class="letterbox-bottom"></div>' : ""}
    ${styleConfig.brandText ? `<div class="brand">${escapeHtml(styleConfig.brandText)}</div>` : ""}
    ${
      styleConfig.showDurationBadge && styleConfig.durationBadgeText
        ? `<div class="badge">${escapeHtml(styleConfig.durationBadgeText)}</div>`
        : ""
    }
    <h1 class="headline">${escapeHtml(titleText)}</h1>
    ${subtitleText ? `<p class="subtitle">${escapeHtml(subtitleText)}</p>` : ""}
  </div>
</body>
</html>`;
}

export function formatHumanDurationLabel(durationSeconds: number): {
  shortUpper: string;
  naturalPhrase: string;
} {
  if (durationSeconds % 3600 === 0 && durationSeconds >= 3600) {
    const hrs = durationSeconds / 3600;
    return {
      shortUpper: `${hrs} HOUR`,
      naturalPhrase: hrs === 1 ? "1-hour" : `${hrs}-hour`,
    };
  }
  if (durationSeconds % 60 === 0 && durationSeconds >= 60) {
    const mins = durationSeconds / 60;
    return {
      shortUpper: `${mins} MINUTE`,
      naturalPhrase: mins === 1 ? "1-minute" : `${mins}-minute`,
    };
  }
  return {
    shortUpper: `${durationSeconds} SECOND`,
    naturalPhrase: `${durationSeconds}-second`,
  };
}

export interface MetadataGenerationResult {
  titleSuggestions: string[];
  title: string;
  description: string;
  tags: string[];
  hashtags: string[];
  categoryId: string;
  playlistSuggestion: string;
  aiGenerated: boolean;
  modelUsed: string;
}

export function buildRuleBasedMetadataSuggestions(input: {
  durationSeconds: number;
  style: string;
  resolution: string;
  themeHint?: string;
}): MetadataGenerationResult {
  const { shortUpper, naturalPhrase } = formatHumanDurationLabel(input.durationSeconds);
  const clockFormatted = formatCountdown(input.durationSeconds).formatted;
  const styleLabel = input.style.replace(/_/g, " ").toLowerCase();
  const theme = input.themeHint?.trim();

  const titleCase = (s: string) =>
    s
      .split(" ")
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");

  const humanUpperTitle = titleCase(shortUpper);
  const resTag = input.resolution === "4K" ? "4K UHD" : "Full HD";

  const titleSuggestions = [
    theme
      ? `${humanUpperTitle} ${theme} Countdown Timer | ${resTag}`
      : `${humanUpperTitle} Countdown Timer | ${titleCase(styleLabel)} Clock | ${resTag}`,
    `${humanUpperTitle} Timer (${clockFormatted}) — Clean Full Screen Countdown`,
    `Silent ${humanUpperTitle} Focus Timer | Productivity & Study Countdown`,
    `${humanUpperTitle} Countdown Clock for Work, Study & Events`,
  ];

  const description = [
    `Use this ${naturalPhrase} countdown timer (${clockFormatted}) in ${resTag} for study sessions, deep work, productivity blocks, workouts, classroom activities, and live events.`,
    "",
    `Features:`,
    `- Exact ${clockFormatted} frame-accurate countdown`,
    `- Crisp ${resTag} ${styleLabel} visual design`,
    `- Easy-to-read full-screen display`,
    "",
    `Bookmark or add this timer to your daily focus playlist.`,
  ].join("\n");

  const baseTags = [
    `${shortUpper.toLowerCase()} timer`,
    `${shortUpper.toLowerCase()} countdown`,
    "countdown timer",
    "study timer",
    "focus timer",
    "productivity clock",
    `${styleLabel} timer`,
    "pomodoro timer",
  ];
  if (theme) baseTags.unshift(`${theme.toLowerCase()} timer`);

  const hashtags = [
    `#${shortUpper.replace(/\s+/g, "")}Timer`,
    "#CountdownTimer",
    "#StudyTimer",
    "#DeepWork",
  ];

  const playlistSuggestion =
    input.durationSeconds >= 3600
      ? "Long Focus & Marathon Timers (1h–24h)"
      : input.durationSeconds >= 1500
      ? "Deep Work & Pomodoro Study Timers"
      : "Quick Interval & Sprint Countdowns";

  return {
    titleSuggestions,
    title: titleSuggestions[0]!,
    description,
    tags: Array.from(new Set(baseTags)).slice(0, 15),
    hashtags,
    categoryId: "27", // Education
    playlistSuggestion,
    aiGenerated: false,
    modelUsed: "rule-based-seo-v1",
  };
}

export function buildCandidateMetadataPool(input: {
  durationSeconds: number;
  style: string;
  resolution: string;
  themeHint?: string;
}) {
  const { shortUpper, naturalPhrase } = formatHumanDurationLabel(input.durationSeconds);
  const clockFormatted = formatCountdown(input.durationSeconds).formatted;
  const styleLabel = input.style.replace(/_/g, " ").toLowerCase();
  const theme = input.themeHint?.trim();

  const titleCase = (s: string) =>
    s
      .split(" ")
      .filter(Boolean)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ");

  const humanUpperTitle = titleCase(shortUpper);
  const resTag = input.resolution === "4K" ? "4K UHD" : "Full HD";

  const candidateTitles = [
    ...(theme
      ? [
          `${humanUpperTitle} ${theme} Countdown Timer | ${resTag}`,
          `${humanUpperTitle} Timer for ${theme} (${clockFormatted}) — Clean Clock`,
          `Silent ${humanUpperTitle} ${theme} Timer | No Music Countdown`,
        ]
      : []),
    `${humanUpperTitle} Countdown Timer | ${titleCase(styleLabel)} Clock | ${resTag}`,
    `${humanUpperTitle} Timer (${clockFormatted}) — Full Screen Countdown`,
    `Silent ${humanUpperTitle} Focus Timer | Deep Work & Study Clock`,
    `${humanUpperTitle} Pomodoro & Study Countdown | Minimal Dark Screen`,
    `${humanUpperTitle} Visual Countdown Clock for Classroom, Work & Events`,
    `${humanUpperTitle} Ambient Productivity Timer | ${resTag} ${titleCase(styleLabel)}`,
  ];

  const candidateDescriptions = [
    [
      `Use this ${naturalPhrase} countdown timer (${clockFormatted}) in ${resTag} for ${
        theme || "study sessions, deep work, productivity blocks, workouts, and live events"
      }.`,
      "",
      `Features:`,
      `- Exact ${clockFormatted} frame-accurate countdown`,
      `- Crisp ${resTag} ${styleLabel} visual design`,
      `- Clean full-screen layout with zero distractions`,
    ].join("\n"),
    [
      `Stay focused with this ${naturalPhrase} ${styleLabel} countdown clock (${clockFormatted}).`,
      `Designed in ${resTag} for ${
        theme || "pomodoro sessions, classroom timing, presentations, and focused work"
      }.`,
    ].join("\n\n"),
    [
      `A clean ${naturalPhrase} timer video (${clockFormatted}) rendered in ${resTag}.`,
      `Ideal for ${theme || "silent study rooms, desk setups, fitness intervals, and stream countdowns"}.`,
    ].join("\n\n"),
  ];

  return {
    candidateTitles: Array.from(new Set(candidateTitles)),
    candidateDescriptions,
  };
}
