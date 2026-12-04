import { calculateRemainingSeconds, computeTotalFrames } from "@timeflow/shared";

/**
 * Video Rendering Engine entrypoint (expanded in Phase 3 with Remotion + FFmpeg).
 */
export function getEngineCapabilities() {
  return {
    phase: 1,
    ffmpegEnabled: true,
    remotionReady: false,
    deterministicMath: { calculateRemainingSeconds, computeTotalFrames },
  };
}
