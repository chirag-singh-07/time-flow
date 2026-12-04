/**
 * Deterministic frame-based countdown calculation.
 * Never depends on wall-clock timers or setInterval.
 */
export function computeTotalFrames(durationSeconds: number, fps: number): number {
  if (durationSeconds <= 0 || fps <= 0) {
    throw new Error("durationSeconds and fps must be positive numbers");
  }
  return Math.round(durationSeconds * fps);
}

/**
 * Calculates remaining seconds at an exact frame index.
 * Frame 0 shows full durationSeconds; final frame reaches 0.
 */
export function calculateRemainingSeconds(
  durationSeconds: number,
  frameIndex: number,
  fps: number
): number {
  const clampedFrame = Math.max(0, frameIndex);
  const elapsedSeconds = clampedFrame / fps;
  const remaining = Math.max(0, durationSeconds - elapsedSeconds);
  const rounded = Math.max(0, Math.ceil(remaining - 1e-9));
  return rounded === 0 ? 0 : rounded;
}

/**
 * Computes normalized progress in [0, 1] where 0 = start, 1 = finished.
 */
export function calculateProgressRatio(
  durationSeconds: number,
  frameIndex: number,
  fps: number
): number {
  const totalFrames = computeTotalFrames(durationSeconds, fps);
  if (totalFrames <= 1) return 1;
  return Math.min(1, Math.max(0, frameIndex / totalFrames));
}

export interface FormattedCountdown {
  hours: string;
  minutes: string;
  seconds: string;
  formatted: string;
  hasHours: boolean;
}

export function formatCountdown(
  totalSeconds: number,
  forceHours = false
): FormattedCountdown {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safeSeconds / 3600);
  const mins = Math.floor((safeSeconds % 3600) / 60);
  const secs = safeSeconds % 60;

  const pad = (n: number) => n.toString().padStart(2, "0");
  const hasHours = forceHours || hrs > 0;
  const hours = pad(hrs);
  const minutes = pad(mins);
  const seconds = pad(secs);

  return {
    hours,
    minutes,
    seconds,
    hasHours,
    formatted: hasHours ? `${hours}:${minutes}:${seconds}` : `${minutes}:${seconds}`,
  };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export interface FrameTransformInput {
  durationSeconds: number;
  frameIndex: number;
  fps: number;
  animationStyle: "NONE" | "SMOOTH" | "PULSE" | "BOUNCE";
  introAnimation: "NONE" | "FADE" | "SCALE" | "SLIDE";
  endingAnimation: "NONE" | "FADE" | "PULSE" | "FLASH";
}

export interface FrameTransforms {
  opacity: number;
  scale: number;
  translateY: number;
  flashOpacity: number;
  subSecondProgress: number;
}

/**
 * Pure deterministic animation curve calculator for intro, per-second tick,
 * and ending animations based solely on frameIndex and fps.
 */
export function computeFrameTransforms(input: FrameTransformInput): FrameTransforms {
  const { durationSeconds, frameIndex, fps, animationStyle, introAnimation, endingAnimation } =
    input;
  const totalFrames = computeTotalFrames(durationSeconds, fps);
  const safeFrame = Math.max(0, Math.min(totalFrames, frameIndex));
  const elapsedSec = safeFrame / fps;
  const remainingSec = Math.max(0, durationSeconds - elapsedSec);
  const subSecondProgress = (safeFrame % fps) / fps;

  let opacity = 1;
  let scale = 1;
  let translateY = 0;
  let flashOpacity = 0;

  // Intro phase (first 1.0s)
  if (introAnimation !== "NONE" && elapsedSec < 1) {
    const t = Math.min(1, elapsedSec);
    const eased = 1 - Math.pow(1 - t, 3);
    if (introAnimation === "FADE") {
      opacity *= eased;
    } else if (introAnimation === "SCALE") {
      opacity *= eased;
      scale *= 0.84 + 0.16 * eased;
    } else if (introAnimation === "SLIDE") {
      opacity *= eased;
      translateY += (1 - eased) * 28;
    }
  }

  // Ongoing second-beat animation
  if (animationStyle === "PULSE") {
    const beat = Math.sin(subSecondProgress * Math.PI);
    scale *= 1 + 0.018 * beat;
  } else if (animationStyle === "BOUNCE") {
    const bounce = Math.sin(subSecondProgress * Math.PI);
    translateY -= 6 * bounce;
  }

  // Ending phase (last 3.0s)
  if (endingAnimation !== "NONE" && remainingSec <= 3 && durationSeconds >= 3) {
    const endWindow = 1 - remainingSec / 3;
    if (endingAnimation === "FADE" && remainingSec <= 1) {
      opacity *= Math.max(0.15, remainingSec);
    } else if (endingAnimation === "PULSE") {
      const fastBeat = Math.abs(Math.sin(elapsedSec * Math.PI * 2));
      scale *= 1 + 0.045 * fastBeat * endWindow;
    } else if (endingAnimation === "FLASH") {
      flashOpacity = Math.abs(Math.sin(elapsedSec * Math.PI * 3)) * 0.28 * endWindow;
    }
  }

  return {
    opacity: Number(opacity.toFixed(4)),
    scale: Number(scale.toFixed(4)),
    translateY: Number(translateY.toFixed(2)),
    flashOpacity: Number(flashOpacity.toFixed(4)),
    subSecondProgress: Number(subSecondProgress.toFixed(4)),
  };
}
