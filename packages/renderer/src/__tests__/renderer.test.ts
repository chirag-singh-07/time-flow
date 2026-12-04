import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DEFAULT_TIMER_CUSTOMIZATION } from "@timeflow/shared";
import {
  buildFfmpegAudioPlan,
  probeVideoCapabilities,
  renderTimerVideo,
  selectRenderingStrategy,
} from "../index.js";

describe("rendering engine strategy and ffmpeg pipeline", () => {
  it("selects fast-path for minimal/long timers and remotion for rich circular styles", () => {
    assert.equal(
      selectRenderingStrategy("AUTO", "MINIMAL", 60, DEFAULT_TIMER_CUSTOMIZATION),
      "FFMPEG_FAST_PATH"
    );
    assert.equal(
      selectRenderingStrategy("AUTO", "CIRCULAR", 60, DEFAULT_TIMER_CUSTOMIZATION),
      "REMOTION"
    );
    assert.equal(
      selectRenderingStrategy("AUTO", "CIRCULAR", 7200, DEFAULT_TIMER_CUSTOMIZATION),
      "FFMPEG_FAST_PATH"
    );
  });

  it("builds FFmpeg audio filter plans for ticking and none modes", () => {
    const none = buildFfmpegAudioPlan(
      { mode: "NONE", volume: 0.7, fadeInSeconds: 1, fadeOutSeconds: 1, bellAtEnd: false },
      null,
      10
    );
    assert.equal(none.hasAudio, false);

    const ticking = buildFfmpegAudioPlan(
      { mode: "TICKING", volume: 0.8, fadeInSeconds: 0, fadeOutSeconds: 1, bellAtEnd: true },
      null,
      10
    );
    assert.equal(ticking.hasAudio, true);
    assert.ok(ticking.filterComplexAudio?.includes("[aout]"));
  });

  it("renders and validates a real 3-second 1080p MP4 with ticking AAC audio via FFmpeg fast-path", async () => {
    const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), "timeflow-render-test-"));
    try {
      const caps = await probeVideoCapabilities(tmpRoot);
      assert.equal(caps.ffmpegAvailable, true);
      assert.equal(caps.ffprobeAvailable, true);

      const res = await renderTimerVideo({
        jobId: "unit-test-job",
        userId: "unit-test-user",
        title: "Unit Test 3s Timer",
        durationSeconds: 3,
        style: "MINIMAL",
        resolution: "1080p",
        aspectRatio: "16:9",
        fps: 30,
        bitrateKbps: 4000,
        strategy: "FFMPEG_FAST_PATH",
        customization: {
          ...DEFAULT_TIMER_CUSTOMIZATION,
          showLabel: false,
          label: "",
        },
        audioSettings: {
          mode: "TICKING",
          volume: 0.7,
          fadeInSeconds: 0,
          fadeOutSeconds: 0.5,
          bellAtEnd: true,
        },
        storageRoot: tmpRoot,
        customAudioAbsPath: null,
      });

      assert.equal(res.strategyUsed, "FFMPEG_FAST_PATH");
      assert.equal(res.metadata.width, 1920);
      assert.equal(res.metadata.height, 1080);
      assert.equal(res.metadata.codec, "h264");
      assert.equal(res.metadata.audioCodec, "aac");
      assert.ok(Math.abs(res.metadata.durationSeconds - 3) <= 0.25);
      assert.ok(fs.existsSync(res.absoluteFilePath));
      assert.ok(res.metadata.fileSizeBytes > 10000);
    } finally {
      await fsp.rm(tmpRoot, { recursive: true, force: true });
    }
  });
});
