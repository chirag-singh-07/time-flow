import fsp from "node:fs/promises";
import path from "node:path";
import {
  getRenderDimensions,
  type AspectRatio,
  type AudioSettings,
  type RenderStrategy,
  type ResolutionPreset,
  type TimerCustomization,
  type TimerStyle,
} from "@timeflow/shared";
import {
  probeVideoCapabilities,
  renderWithFfmpegFastPath,
  selectRenderingStrategy,
  validateRenderedVideo,
  type ValidatedVideoMeta,
} from "./ffmpeg.js";
import { renderWithRemotion } from "./remotion-engine.js";

export * from "./ffmpeg.js";
export * from "./remotion-engine.js";

const MIN_REQUIRED_FREE_DISK_BYTES = 200 * 1024 * 1024; // 200 MB safety floor

export interface RenderPipelineRequest {
  jobId: string;
  userId: string;
  title: string;
  durationSeconds: number;
  style: TimerStyle;
  resolution: ResolutionPreset;
  aspectRatio: AspectRatio;
  fps: number;
  bitrateKbps: number;
  strategy: RenderStrategy;
  customization: TimerCustomization;
  audioSettings: AudioSettings;
  storageRoot: string;
  customAudioAbsPath: string | null;
  signal?: AbortSignal;
  onStrategyResolved?: (resolved: "FFMPEG_FAST_PATH" | "REMOTION") => void;
  onProgress?: (progressPct: number, currentFrame: number) => void;
}

export interface RenderPipelineResult {
  relativeFilePath: string;
  absoluteFilePath: string;
  strategyUsed: "FFMPEG_FAST_PATH" | "REMOTION";
  metadata: ValidatedVideoMeta;
}

export async function renderTimerVideo(
  req: RenderPipelineRequest
): Promise<RenderPipelineResult> {
  const caps = await probeVideoCapabilities(req.storageRoot);
  if (!caps.ffmpegAvailable || !caps.ffprobeAvailable) {
    throw new Error("FFmpeg and FFprobe must be installed and available on PATH");
  }

  if (caps.freeDiskBytes > 0 && caps.freeDiskBytes < MIN_REQUIRED_FREE_DISK_BYTES) {
    throw new Error(
      `Insufficient disk space (${Math.round(caps.freeDiskBytes / 1024 / 1024)} MB free; minimum 200 MB required)`
    );
  }

  const resolvedStrategy = selectRenderingStrategy(
    req.strategy,
    req.style,
    req.durationSeconds,
    req.customization
  );
  req.onStrategyResolved?.(resolvedStrategy);

  const videosDir = path.join(req.storageRoot, "videos", req.userId);
  const tempDir = path.join(req.storageRoot, "temp", req.jobId);
  await fsp.mkdir(videosDir, { recursive: true });
  await fsp.mkdir(tempDir, { recursive: true });

  const fileName = `${req.jobId}.mp4`;
  const relativeFilePath = path.join("videos", req.userId, fileName);
  const absoluteFilePath = path.join(videosDir, fileName);
  const { width, height } = getRenderDimensions(req.resolution, req.aspectRatio);

  try {
    if (resolvedStrategy === "FFMPEG_FAST_PATH") {
      await renderWithFfmpegFastPath({
        outputPath: absoluteFilePath,
        title: req.title,
        durationSeconds: req.durationSeconds,
        style: req.style,
        resolution: req.resolution,
        aspectRatio: req.aspectRatio,
        fps: req.fps,
        bitrateKbps: req.bitrateKbps,
        customization: req.customization,
        audioSettings: req.audioSettings,
        customAudioAbsPath: req.customAudioAbsPath,
        encoder: caps.selectedEncoder,
        signal: req.signal,
        onProgress: req.onProgress,
      });
    } else {
      await renderWithRemotion({
        outputPath: absoluteFilePath,
        tempDir,
        title: req.title,
        durationSeconds: req.durationSeconds,
        style: req.style,
        resolution: req.resolution,
        aspectRatio: req.aspectRatio,
        fps: req.fps,
        bitrateKbps: req.bitrateKbps,
        customization: req.customization,
        audioSettings: req.audioSettings,
        customAudioAbsPath: req.customAudioAbsPath,
        signal: req.signal,
        onProgress: req.onProgress,
      });
    }

    const metadata = await validateRenderedVideo(
      absoluteFilePath,
      req.durationSeconds,
      width,
      height
    );

    return {
      relativeFilePath,
      absoluteFilePath,
      strategyUsed: resolvedStrategy,
      metadata,
    };
  } catch (err) {
    await fsp.rm(absoluteFilePath, { force: true }).catch(() => {});
    throw err;
  } finally {
    await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}
