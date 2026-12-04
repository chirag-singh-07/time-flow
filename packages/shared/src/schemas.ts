import { z } from "zod";
import {
  ASPECT_RATIOS,
  AUDIO_MODES,
  FPS_OPTIONS,
  RESOLUTION_PRESETS,
  TEMPLATE_CATEGORIES,
  TIMER_STYLES,
} from "./constants.js";

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().email("Valid email address is required").toLowerCase(),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email address is required").toLowerCase(),
  password: z.string().min(1, "Password is required").max(128),
});

export const timerCustomizationSchema = z.object({
  fontFamily: z.string().min(1).max(80).default("JetBrains Mono"),
  fontSize: z.number().int().min(24).max(320).default(180),
  fontWeight: z.enum(["400", "500", "600", "700", "800"]).default("700"),
  textColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#FFFFFF"),
  accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#6366F1"),
  backgroundColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#07080D"),
  backgroundType: z.enum(["SOLID", "GRADIENT", "IMAGE"]).default("GRADIENT"),
  gradientFrom: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#090B14"),
  gradientTo: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default("#131836"),
  gradientAngle: z.number().int().min(0).max(360).default(135),
  backgroundImageUrl: z.string().max(500).default(""),
  borderRadius: z.number().int().min(0).max(120).default(24),
  clockScale: z.number().min(0.4).max(2.0).default(1),
  alignment: z.enum(["CENTER", "TOP", "BOTTOM", "LEFT", "RIGHT"]).default("CENTER"),
  animationStyle: z.enum(["NONE", "SMOOTH", "PULSE", "BOUNCE"]).default("SMOOTH"),
  showProgressBar: z.boolean().default(false),
  showCircularProgress: z.boolean().default(true),
  glowIntensity: z.number().int().min(0).max(100).default(24),
  shadowIntensity: z.number().int().min(0).max(100).default(18),
  showDateTime: z.boolean().default(false),
  introAnimation: z.enum(["NONE", "FADE", "SCALE", "SLIDE"]).default("FADE"),
  endingAnimation: z.enum(["NONE", "FADE", "PULSE", "FLASH"]).default("PULSE"),
  showLabel: z.boolean().default(true),
  label: z.string().max(80).default("FOCUS SESSION"),
});

export type TimerCustomization = z.infer<typeof timerCustomizationSchema>;

export const audioSettingsSchema = z.object({
  mode: z.enum(AUDIO_MODES).default("NONE"),
  volume: z.number().min(0).max(1).default(0.7),
  fadeInSeconds: z.number().min(0).max(30).default(1),
  fadeOutSeconds: z.number().min(0).max(30).default(2),
  bellAtEnd: z.boolean().default(true),
  assetId: z.string().nullable().optional(),
});

export type AudioSettings = z.infer<typeof audioSettingsSchema>;

export const createTimerConfigSchema = z.object({
  name: z.string().trim().min(1, "Configuration name is required").max(120),
  description: z.string().trim().max(500).optional().default(""),
  durationSeconds: z
    .number()
    .int()
    .min(1, "Duration must be at least 1 second")
    .max(172800, "Duration cannot exceed 48 hours"),
  style: z.enum(TIMER_STYLES),
  resolution: z.enum(RESOLUTION_PRESETS).default("1080p"),
  aspectRatio: z.enum(ASPECT_RATIOS).default("16:9"),
  fps: z.number().int().refine((v) => (FPS_OPTIONS as readonly number[]).includes(v), {
    message: "FPS must be 24, 30, or 60",
  }),
  customization: timerCustomizationSchema,
  audioSettings: audioSettingsSchema,
  templateId: z.string().nullable().optional(),
});

export const updateTimerConfigSchema = createTimerConfigSchema.partial();

export const createTemplateSchema = z.object({
  name: z.string().trim().min(2, "Template name must be at least 2 characters").max(100),
  description: z.string().trim().max(400).optional().default(""),
  category: z.enum(TEMPLATE_CATEGORIES),
  style: z.enum(TIMER_STYLES),
  customization: timerCustomizationSchema,
});

export const updateTemplateSchema = createTemplateSchema.partial();

export const applicationSettingsSchema = z.object({
  defaultResolution: z.enum(RESOLUTION_PRESETS).default("1080p"),
  defaultFps: z.number().int().default(30),
  defaultBitrateKbps: z.number().int().min(1000).max(50000).default(8000),
  defaultStyle: z.enum(TIMER_STYLES).default("DIGITAL"),
  defaultAudioMode: z.enum(AUDIO_MODES).default("NONE"),
  defaultVisibility: z.enum(["PRIVATE", "UNLISTED", "PUBLIC"]).default("PRIVATE"),
  publishingTimezone: z.string().min(1).max(80).default("UTC"),
  storagePath: z.string().min(1).max(260).default("./storage"),
  renderConcurrency: z.number().int().min(1).max(16).default(2),
});

export const RENDER_STRATEGIES = ["AUTO", "FFMPEG_FAST_PATH", "REMOTION"] as const;
export type RenderStrategy = (typeof RENDER_STRATEGIES)[number];

export const createRenderJobSchema = z.object({
  timerConfigId: z.string().min(1, "Timer configuration is required"),
  title: z.string().trim().min(1).max(140).optional(),
  durationOverrideSeconds: z.number().int().min(1).max(172800).optional(),
  resolution: z.enum(RESOLUTION_PRESETS).optional(),
  aspectRatio: z.enum(ASPECT_RATIOS).optional(),
  fps: z
    .number()
    .int()
    .refine((v) => (FPS_OPTIONS as readonly number[]).includes(v), {
      message: "FPS must be 24, 30, or 60",
    })
    .optional(),
  bitrateKbps: z.number().int().min(1000).max(50000).default(8000),
  strategy: z.enum(RENDER_STRATEGIES).default("AUTO"),
  priority: z.number().int().min(1).max(10).default(5),
});

export const createUploadJobSchema = z.object({
  videoId: z.string().min(1, "Video is required"),
  channelId: z.string().min(1, "YouTube channel is required"),
  visibility: z.enum(["PRIVATE", "UNLISTED", "PUBLIC"]).default("PRIVATE"),
  allowDuplicate: z.boolean().default(false),
});
