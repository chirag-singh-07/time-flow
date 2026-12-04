import { bundle } from "@remotion/bundler";
import { makeCancelSignal, renderMedia, selectComposition } from "@remotion/renderer";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  computeTotalFrames,
  getRenderDimensions,
  type AspectRatio,
  type AudioSettings,
  type ResolutionPreset,
  type TimerCustomization,
  type TimerStyle,
} from "@timeflow/shared";
import { muxAudioWithVideo } from "./ffmpeg.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

let cachedBundleLocation: string | null = null;

function findLocalBrowserExecutable(): string | undefined {
  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
        ]
      : [
          "/usr/bin/chromium",
          "/usr/bin/chromium-browser",
          "/usr/bin/google-chrome",
        ];
  return candidates.find((p) => fs.existsSync(p));
}

async function getRemotionBundle(): Promise<string> {
  if (cachedBundleLocation && fs.existsSync(cachedBundleLocation)) {
    return cachedBundleLocation;
  }

  // Resolve Root.tsx or compiled Root.js cleanly
  const tsxEntry = path.resolve(__dirname, "remotion/Root.tsx");
  const srcFallback = path.resolve(__dirname, "../src/remotion/Root.tsx");
  const entryPoint = fs.existsSync(tsxEntry) ? tsxEntry : srcFallback;

  cachedBundleLocation = await bundle({
    entryPoint,
    webpackOverride: (config) => ({
      ...config,
      resolve: {
        ...config.resolve,
        extensionAlias: {
          ".js": [".ts", ".tsx", ".js"],
          ".jsx": [".tsx", ".jsx"],
        },
      },
    }),
    onProgress: () => {},
  });
  return cachedBundleLocation;
}

export interface RemotionRenderOptions {
  outputPath: string;
  tempDir: string;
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
  signal?: AbortSignal;
  onProgress?: (progressPct: number, currentFrame: number) => void;
}

export async function renderWithRemotion(opts: RemotionRenderOptions): Promise<void> {
  const serveUrl = await getRemotionBundle();
  const { width, height } = getRenderDimensions(opts.resolution, opts.aspectRatio);
  const totalFrames = computeTotalFrames(opts.durationSeconds, opts.fps);
  const browserExecutable = findLocalBrowserExecutable();

  const inputProps = {
    durationSeconds: opts.durationSeconds,
    style: opts.style,
    customization: opts.customization,
  };

  const baseComp = await selectComposition({
    serveUrl,
    id: "TimeFlowTimer",
    inputProps,
    browserExecutable,
  });

  const composition = {
    ...baseComp,
    width,
    height,
    fps: opts.fps,
    durationInFrames: totalFrames,
  };

  const { cancelSignal, cancel } = makeCancelSignal();
  const onAbort = () => cancel();
  if (opts.signal) {
    if (opts.signal.aborted) {
      cancel();
    } else {
      opts.signal.addEventListener("abort", onAbort, { once: true });
    }
  }

  const videoOnlyPath =
    opts.audioSettings.mode === "NONE"
      ? opts.outputPath
      : path.join(opts.tempDir, "remotion-video-only.mp4");

  try {
    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: videoOnlyPath,
      inputProps,
      videoBitrate: `${opts.bitrateKbps}k`,
      pixelFormat: "yuv420p",
      browserExecutable,
      cancelSignal,
      onProgress: ({ progress, renderedFrames }) => {
        const pct = opts.audioSettings.mode === "NONE" ? progress * 100 : progress * 92;
        opts.onProgress?.(Number(pct.toFixed(1)), renderedFrames);
      },
    });

    if (opts.signal?.aborted) {
      throw new Error("RENDER_CANCELLED");
    }

    if (opts.audioSettings.mode !== "NONE") {
      await muxAudioWithVideo(
        videoOnlyPath,
        opts.outputPath,
        opts.title,
        opts.durationSeconds,
        opts.audioSettings,
        opts.customAudioAbsPath,
        opts.signal
      );
      opts.onProgress?.(100, totalFrames);
    }
  } finally {
    opts.signal?.removeEventListener("abort", onAbort);
  }
}
