import { execFile, spawn } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import {
  computeTotalFrames,
  getRenderDimensions,
  type AspectRatio,
  type AudioSettings,
  type RenderStrategy,
  type ResolutionPreset,
  type TimerCustomization,
  type TimerStyle,
} from "@timeflow/shared";

const execFileAsync = promisify(execFile);

export function getFfmpegPath(): string {
  return process.env.FFMPEG_PATH || "ffmpeg";
}

export function getFfprobePath(): string {
  return process.env.FFPROBE_PATH || "ffprobe";
}

export interface VideoCapabilities {
  ffmpegAvailable: boolean;
  ffprobeAvailable: boolean;
  hardwareEncoders: string[];
  selectedEncoder: string;
  freeDiskBytes: number;
}

let cachedCapabilities: VideoCapabilities | null = null;

export async function probeVideoCapabilities(storageRoot: string): Promise<VideoCapabilities> {
  let freeDiskBytes = 0;
  try {
    await fsp.mkdir(storageRoot, { recursive: true });
    const stats = fs.statfsSync(storageRoot);
    freeDiskBytes = Number(stats.bavail) * Number(stats.bsize);
  } catch {
    freeDiskBytes = 0;
  }

  if (cachedCapabilities) {
    return { ...cachedCapabilities, freeDiskBytes };
  }

  let ffmpegAvailable = false;
  let ffprobeAvailable = false;
  const hardwareEncoders: string[] = [];

  try {
    const { stdout } = await execFileAsync(getFfmpegPath(), ["-hide_banner", "-encoders"]);
    ffmpegAvailable = true;
    for (const candidate of ["h264_nvenc", "h264_qsv", "h264_amf"]) {
      if (stdout.includes(candidate)) {
        hardwareEncoders.push(candidate);
      }
    }
  } catch {
    ffmpegAvailable = false;
  }

  try {
    await execFileAsync(getFfprobePath(), ["-version"]);
    ffprobeAvailable = true;
  } catch {
    ffprobeAvailable = false;
  }

  // Prefer libx264 unless hardware encoder is explicitly enabled and verified,
  // because some systems advertise NVENC/AMF drivers without active GPU hardware.
  const selectedEncoder =
    process.env.PREFER_HW_ENCODER === "true" && hardwareEncoders[0]
      ? hardwareEncoders[0]
      : "libx264";

  cachedCapabilities = {
    ffmpegAvailable,
    ffprobeAvailable,
    hardwareEncoders,
    selectedEncoder,
    freeDiskBytes,
  };

  return cachedCapabilities;
}

export function selectRenderingStrategy(
  requested: RenderStrategy,
  style: TimerStyle,
  durationSeconds: number,
  customization: TimerCustomization
): "FFMPEG_FAST_PATH" | "REMOTION" {
  if (requested === "FFMPEG_FAST_PATH") return "FFMPEG_FAST_PATH";
  if (requested === "REMOTION") return "REMOTION";

  // Long-duration timers (> 30 min) or flat/minimal styles route to FFmpeg fast-path
  // so millions of frames never bottleneck inside headless Chromium.
  const simpleStyles: TimerStyle[] = [
    "DIGITAL",
    "MINIMAL",
    "MINIMALIST_TYPOGRAPHY",
    "PROGRESS_BAR",
  ];
  if (durationSeconds > 1800) {
    return "FFMPEG_FAST_PATH";
  }
  if (
    simpleStyles.includes(style) &&
    customization.backgroundType !== "IMAGE" &&
    customization.introAnimation === "NONE" &&
    customization.endingAnimation === "NONE" &&
    customization.animationStyle === "NONE"
  ) {
    return "FFMPEG_FAST_PATH";
  }
  if (simpleStyles.includes(style)) {
    return "FFMPEG_FAST_PATH";
  }
  return "REMOTION";
}

function escapeFfmpegPath(rawPath: string): string {
  return rawPath.replace(/\\/g, "/").replace(/:/g, "\\:");
}

function resolveWindowsOrUnixFont(fontFamily: string): string {
  if (process.platform === "win32") {
    const winFonts = "C:/Windows/Fonts";
    const candidates =
      fontFamily === "JetBrains Mono"
        ? ["consolab.ttf", "consola.ttf", "lucon.ttf", "arial.ttf"]
        : ["segoeuib.ttf", "arialbd.ttf", "arial.ttf", "consola.ttf"];
    for (const file of candidates) {
      const full = path.join(winFonts, file);
      if (fs.existsSync(full)) {
        return escapeFfmpegPath(full);
      }
    }
  }
  return escapeFfmpegPath("/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf");
}

function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/:/g, "\\:")
    .replace(/'/g, "\\'")
    .replace(/%/g, "\\%");
}

export interface FfmpegAudioFilterResult {
  inputArgs: string[];
  filterComplexAudio: string | null;
  audioMapArgs: string[];
  hasAudio: boolean;
}

export function buildFfmpegAudioPlan(
  audioSettings: AudioSettings,
  customAudioAbsPath: string | null,
  durationSeconds: number
): FfmpegAudioFilterResult {
  const mode = audioSettings.mode;
  if (mode === "NONE") {
    return { inputArgs: [], filterComplexAudio: null, audioMapArgs: ["-an"], hasAudio: false };
  }

  const vol = Math.max(0.05, Math.min(1, audioSettings.volume));
  const fadeIn = Math.max(0, Math.min(durationSeconds / 2, audioSettings.fadeInSeconds));
  const fadeOut = Math.max(0, Math.min(durationSeconds / 2, audioSettings.fadeOutSeconds));
  const fadeOutStart = Math.max(0, durationSeconds - fadeOut);
  const fadeFilter =
    (fadeIn > 0 ? `,afade=t=in:st=0:d=${fadeIn}` : "") +
    (fadeOut > 0 ? `,afade=t=out:st=${fadeOutStart}:d=${fadeOut}` : "");

  if (mode === "CUSTOM" && customAudioAbsPath && fs.existsSync(customAudioAbsPath)) {
    return {
      inputArgs: ["-stream_loop", "-1", "-i", customAudioAbsPath],
      filterComplexAudio: `[1:a]atrim=duration=${durationSeconds},asetpts=PTS-STARTPTS,volume=${vol}${fadeFilter}[aout]`,
      audioMapArgs: ["-map", "[aout]", "-c:a", "aac", "-b:a", "192k"],
      hasAudio: true,
    };
  }

  if (mode === "TICKING") {
    // 1 Hz crisp mechanical tick pulse using aevalsrc
    const expr = `if(lt(mod(t,1),0.03),sin(2*PI*950*t)*exp(-mod(t,1)*90),0)`;
    return {
      inputArgs: [
        "-f",
        "lavfi",
        "-i",
        `aevalsrc='${expr}':s=44100:d=${durationSeconds}`,
      ],
      filterComplexAudio: `[1:a]volume=${vol}${fadeFilter}[aout]`,
      audioMapArgs: ["-map", "[aout]", "-c:a", "aac", "-b:a", "128k"],
      hasAudio: true,
    };
  }

  if (mode === "BELL_ON_END") {
    const bellStart = Math.max(0, durationSeconds - 1.8);
    const expr = `if(gte(t,${bellStart}),(sin(2*PI*523.25*(t-${bellStart}))+0.5*sin(2*PI*1046.5*(t-${bellStart})))*exp(-(t-${bellStart})*2.2),0)`;
    return {
      inputArgs: [
        "-f",
        "lavfi",
        "-i",
        `aevalsrc='${expr}':s=44100:d=${durationSeconds}`,
      ],
      filterComplexAudio: `[1:a]volume=${vol}[aout]`,
      audioMapArgs: ["-map", "[aout]", "-c:a", "aac", "-b:a", "128k"],
      hasAudio: true,
    };
  }

  // AMBIENT or BACKGROUND_MUSIC warm chord drone
  const freqs = mode === "AMBIENT" ? [110, 164.81, 220] : [130.81, 196.0, 261.63];
  const expr = `0.25*(sin(2*PI*${freqs[0]}*t)+0.7*sin(2*PI*${freqs[1]}*t)+0.5*sin(2*PI*${freqs[2]}*t))`;
  return {
    inputArgs: [
      "-f",
      "lavfi",
      "-i",
      `aevalsrc='${expr}':s=44100:d=${durationSeconds}`,
    ],
    filterComplexAudio: `[1:a]volume=${(vol * 0.45).toFixed(3)}${fadeFilter}[aout]`,
    audioMapArgs: ["-map", "[aout]", "-c:a", "aac", "-b:a", "160k"],
    hasAudio: true,
  };
}

export interface FastPathRenderOptions {
  outputPath: string;
  title: string;
  durationSeconds: number;
  style: TimerStyle;
  resolution: ResolutionPreset;
  aspectRatio: AspectRatio;
  fps: number;
  bitrateKbps: number;
  customization: TimerCustomization;
  audioSettings: AudioSettings;
  customAudioAbsPath: string | null;
  encoder?: string;
  signal?: AbortSignal;
  onProgress?: (progressPct: number, currentFrame: number) => void;
}

export async function renderWithFfmpegFastPath(opts: FastPathRenderOptions): Promise<void> {
  const { width, height } = getRenderDimensions(opts.resolution, opts.aspectRatio);
  const totalFrames = computeTotalFrames(opts.durationSeconds, opts.fps);
  const fontPath = resolveWindowsOrUnixFont(opts.customization.fontFamily);

  const bgHex =
    opts.customization.backgroundType === "GRADIENT"
      ? opts.customization.gradientFrom
      : opts.customization.backgroundColor;
  const bgColor = `0x${bgHex.replace("#", "")}`;
  const textColor = `0x${opts.customization.textColor.replace("#", "")}`;
  const accentColor = `0x${opts.customization.accentColor.replace("#", "")}`;

  const scaleToCanvas = Math.min(width, height) / 1080;
  const fontSize = Math.max(
    42,
    Math.round(opts.customization.fontSize * opts.customization.clockScale * scaleToCanvas * 1.15)
  );

  // Deterministic frame-timestamp countdown expression
  const dur = opts.durationSeconds;
  const showHours = dur >= 3600;
  const countdownExpr = showHours
    ? `%{eif\\:trunc(max(0\\,${dur}-t+0.999)/3600)\\:d\\:2}\\:%{eif\\:mod(trunc(max(0\\,${dur}-t+0.999)/60)\\,60)\\:d\\:2}\\:%{eif\\:mod(trunc(max(0\\,${dur}-t+0.999))\\,60)\\:d\\:2}`
    : `%{eif\\:mod(trunc(max(0\\,${dur}-t+0.999)/60)\\,60)\\:d\\:2}\\:%{eif\\:mod(trunc(max(0\\,${dur}-t+0.999))\\,60)\\:d\\:2}`;

  const filters: string[] = [];
  const showLabel =
    opts.customization.showLabel !== false && Boolean(opts.customization.label?.trim());
  const labelOffset = showLabel ? Math.round(35 * scaleToCanvas) : 0;

  if (showLabel) {
    const labelText = escapeDrawtext(opts.customization.label.toUpperCase());
    const labelSize = Math.max(18, Math.round(28 * scaleToCanvas));
    filters.push(
      `drawtext=fontfile='${fontPath}':text='${labelText}':fontcolor=${accentColor}:fontsize=${labelSize}:x=(w-text_w)/2:y=(h-text_h)/2-${Math.round(
        fontSize * 0.85
      )}`
    );
  }

  filters.push(
    `drawtext=fontfile='${fontPath}':text='${countdownExpr}':fontcolor=${textColor}:fontsize=${fontSize}:x=(w-text_w)/2:y=(h-text_h)/2+${labelOffset}`
  );

  if (opts.style === "PROGRESS_BAR" || opts.customization.showProgressBar) {
    const barW = Math.round(width * 0.45);
    const barH = Math.max(8, Math.round(14 * scaleToCanvas));
    const barX = Math.round((width - barW) / 2);
    const barY = Math.round(height / 2 + fontSize * 0.78 + labelOffset);
    filters.push(
      `drawbox=x=${barX}:y=${barY}:w=${barW}:h=${barH}:color=white@0.15:t=fill`
    );
    filters.push(
      `drawbox=x=${barX}:y=${barY}:w='max(2,${barW}*(1-min(1,t/${dur})))':h=${barH}:color=${accentColor}:t=fill`
    );
  }

  const audioPlan = buildFfmpegAudioPlan(
    opts.audioSettings,
    opts.customAudioAbsPath,
    opts.durationSeconds
  );

  const videoFilter = filters.join(",");
  const filterComplexParts = [`[0:v]${videoFilter}[vout]`];
  if (audioPlan.filterComplexAudio) {
    filterComplexParts.push(audioPlan.filterComplexAudio);
  }

  const encoder = opts.encoder || "libx264";
  const args: string[] = [
    "-y",
    "-f",
    "lavfi",
    "-i",
    `color=c=${bgColor}:s=${width}x${height}:r=${opts.fps}:d=${opts.durationSeconds}`,
    ...audioPlan.inputArgs,
    "-filter_complex",
    filterComplexParts.join(";"),
    "-map",
    "[vout]",
    ...audioPlan.audioMapArgs,
    "-c:v",
    encoder,
    "-pix_fmt",
    "yuv420p",
    "-b:v",
    `${opts.bitrateKbps}k`,
    "-r",
    String(opts.fps),
    "-movflags",
    "+faststart",
    "-metadata",
    `title=${opts.title}`,
    "-metadata",
    "encoder=TimeFlow Studio",
    "-progress",
    "pipe:1",
    "-nostats",
    opts.outputPath,
  ];

  await runFfmpegWithProgress(args, opts.durationSeconds, totalFrames, opts.signal, opts.onProgress);
}

export async function muxAudioWithVideo(
  videoOnlyPath: string,
  outputPath: string,
  title: string,
  durationSeconds: number,
  audioSettings: AudioSettings,
  customAudioAbsPath: string | null,
  signal?: AbortSignal
): Promise<void> {
  const audioPlan = buildFfmpegAudioPlan(audioSettings, customAudioAbsPath, durationSeconds);
  if (!audioPlan.hasAudio) {
    await fsp.copyFile(videoOnlyPath, outputPath);
    return;
  }

  const args: string[] = [
    "-y",
    "-i",
    videoOnlyPath,
    ...audioPlan.inputArgs,
    "-filter_complex",
    audioPlan.filterComplexAudio!,
    "-map",
    "0:v",
    "-map",
    "[aout]",
    "-c:v",
    "copy",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    "-shortest",
    "-movflags",
    "+faststart",
    "-metadata",
    `title=${title}`,
    outputPath,
  ];

  await runFfmpegWithProgress(args, durationSeconds, durationSeconds, signal);
}

function runFfmpegWithProgress(
  args: string[],
  durationSeconds: number,
  totalFrames: number,
  signal?: AbortSignal,
  onProgress?: (progressPct: number, currentFrame: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(/*turbopackIgnore: true*/ getFfmpegPath(), args, {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    let cancelled = false;

    const onAbort = () => {
      cancelled = true;
      child.kill("SIGTERM");
    };
    if (signal) {
      if (signal.aborted) {
        onAbort();
      } else {
        signal.addEventListener("abort", onAbort, { once: true });
      }
    }

    child.stdout.on("data", (chunk: Buffer) => {
      if (!onProgress) return;
      const text = chunk.toString();
      const matchUs = text.match(/out_time_us=(\d+)/);
      if (matchUs?.[1]) {
        const outSec = Number(matchUs[1]) / 1_000_000;
        const pct = Math.min(99, Math.max(0, (outSec / durationSeconds) * 100));
        const frame = Math.min(totalFrames, Math.round((pct / 100) * totalFrames));
        onProgress(Number(pct.toFixed(1)), frame);
      }
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
      if (stderr.length > 8000) stderr = stderr.slice(-8000);
    });

    child.on("error", (err) => {
      signal?.removeEventListener("abort", onAbort);
      reject(err);
    });

    child.on("close", (code) => {
      signal?.removeEventListener("abort", onAbort);
      if (cancelled) {
        reject(new Error("RENDER_CANCELLED"));
        return;
      }
      if (code === 0) {
        onProgress?.(100, totalFrames);
        resolve();
      } else {
        reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-800)}`));
      }
    });
  });
}

export interface ValidatedVideoMeta {
  width: number;
  height: number;
  durationSeconds: number;
  codec: string;
  audioCodec: string | null;
  fileSizeBytes: number;
}

export async function validateRenderedVideo(
  filePath: string,
  expectedDurationSeconds: number,
  expectedWidth: number,
  expectedHeight: number
): Promise<ValidatedVideoMeta> {
  const stat = await fsp.stat(filePath);
  if (stat.size <= 0) {
    throw new Error("Rendered video file is empty");
  }

  const { stdout } = await execFileAsync(getFfprobePath(), [
    "-v",
    "quiet",
    "-print_format",
    "json",
    "-show_format",
    "-show_streams",
    filePath,
  ]);

  const parsed = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
    }>;
  };

  const videoStream = parsed.streams?.find((s) => s.codec_type === "video");
  const audioStream = parsed.streams?.find((s) => s.codec_type === "audio");

  if (!videoStream) {
    throw new Error("Rendered MP4 contains no video stream");
  }
  if (videoStream.width !== expectedWidth || videoStream.height !== expectedHeight) {
    throw new Error(
      `Resolution mismatch: expected ${expectedWidth}x${expectedHeight}, got ${videoStream.width}x${videoStream.height}`
    );
  }

  const actualDuration = Number(parsed.format?.duration ?? 0);
  if (Math.abs(actualDuration - expectedDurationSeconds) > 0.5) {
    throw new Error(
      `Duration drift exceeded tolerance: expected ${expectedDurationSeconds}s, got ${actualDuration.toFixed(2)}s`
    );
  }

  return {
    width: videoStream.width,
    height: videoStream.height,
    durationSeconds: actualDuration,
    codec: videoStream.codec_name || "h264",
    audioCodec: audioStream?.codec_name ?? null,
    fileSizeBytes: stat.size,
  };
}
