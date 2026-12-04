export const TIMER_STYLES = [
  "DIGITAL",
  "CIRCULAR",
  "MINIMAL",
  "FLIP_CLOCK",
  "NEON",
  "FUTURISTIC",
  "ANALOG",
  "PROGRESS_BAR",
  "CINEMATIC",
  "MINIMALIST_TYPOGRAPHY",
] as const;

export type TimerStyle = (typeof TIMER_STYLES)[number];

export const TIMER_STYLE_LABELS: Record<TimerStyle, { label: string; description: string }> = {
  DIGITAL: { label: "Digital Countdown", description: "Crisp tabular digital clock with precision readout" },
  CIRCULAR: { label: "Circular Countdown", description: "Smooth radial progress ring around centered digits" },
  MINIMAL: { label: "Minimal Countdown", description: "Clean distraction-free typography on solid canvas" },
  FLIP_CLOCK: { label: "Flip Clock", description: "Split-flap mechanical card aesthetic" },
  NEON: { label: "Neon Countdown", description: "Luminous cyber-glow digits and ambient halo" },
  FUTURISTIC: { label: "Futuristic HUD", description: "Sci-fi telemetry ticks, brackets, and orbital arcs" },
  ANALOG: { label: "Analog Clock", description: "Sweep second hand dial paired with numeric readout" },
  PROGRESS_BAR: { label: "Progress Bar", description: "Linear completion bar with bold remaining time" },
  CINEMATIC: { label: "Cinematic Countdown", description: "Widescreen dramatic framing with vignette & pulse" },
  MINIMALIST_TYPOGRAPHY: { label: "Minimalist Typography", description: "Editorial ultra-large numerals and subtle label" },
};

export const TEMPLATE_CATEGORIES = [
  "MINIMAL",
  "PREMIUM",
  "FUTURISTIC",
  "CINEMATIC",
  "STUDY",
  "FITNESS",
  "EVENTS",
] as const;

export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export const RESOLUTION_PRESETS = ["1080p", "1440p", "4K"] as const;
export type ResolutionPreset = (typeof RESOLUTION_PRESETS)[number];

export const ASPECT_RATIOS = ["16:9", "9:16", "1:1"] as const;
export type AspectRatio = (typeof ASPECT_RATIOS)[number];

export const FPS_OPTIONS = [24, 30, 60] as const;
export type FpsOption = (typeof FPS_OPTIONS)[number];

export const AUDIO_MODES = [
  "NONE",
  "TICKING",
  "BACKGROUND_MUSIC",
  "AMBIENT",
  "BELL_ON_END",
  "CUSTOM",
] as const;
export type AudioMode = (typeof AUDIO_MODES)[number];

export const DURATION_PRESETS = [
  { label: "30s", seconds: 30 },
  { label: "1m", seconds: 60 },
  { label: "5m", seconds: 300 },
  { label: "10m", seconds: 600 },
  { label: "25m", seconds: 1500 },
  { label: "30m", seconds: 1800 },
  { label: "1h", seconds: 3600 },
  { label: "6h", seconds: 21600 },
  { label: "12h", seconds: 43200 },
  { label: "24h", seconds: 86400 },
] as const;

export function getRenderDimensions(
  resolution: ResolutionPreset,
  aspectRatio: AspectRatio
): { width: number; height: number } {
  const baseLongEdge = resolution === "4K" ? 3840 : resolution === "1440p" ? 2560 : 1920;

  if (aspectRatio === "16:9") {
    const height = Math.round((baseLongEdge * 9) / 16);
    return { width: baseLongEdge, height };
  }
  if (aspectRatio === "9:16") {
    const width = Math.round((baseLongEdge * 9) / 16);
    return { width, height: baseLongEdge };
  }
  // 1:1 square
  const side = resolution === "4K" ? 2160 : resolution === "1440p" ? 1440 : 1080;
  return { width: side, height: side };
}

export const DEFAULT_TIMER_CUSTOMIZATION = {
  fontFamily: "JetBrains Mono",
  fontSize: 180,
  fontWeight: "700" as "400" | "500" | "600" | "700" | "800",
  textColor: "#FFFFFF",
  accentColor: "#6366F1",
  backgroundColor: "#07080D",
  backgroundType: "GRADIENT" as "SOLID" | "GRADIENT" | "IMAGE",
  gradientFrom: "#090B14",
  gradientTo: "#131836",
  gradientAngle: 135,
  backgroundImageUrl: "",
  borderRadius: 24,
  clockScale: 1,
  alignment: "CENTER" as "CENTER" | "TOP" | "BOTTOM" | "LEFT" | "RIGHT",
  animationStyle: "SMOOTH" as "NONE" | "SMOOTH" | "PULSE" | "BOUNCE",
  showProgressBar: false,
  showCircularProgress: true,
  glowIntensity: 24,
  shadowIntensity: 18,
  showDateTime: false,
  introAnimation: "FADE" as "NONE" | "FADE" | "SCALE" | "SLIDE",
  endingAnimation: "PULSE" as "NONE" | "FADE" | "PULSE" | "FLASH",
  showLabel: true,
  label: "FOCUS SESSION",
};
