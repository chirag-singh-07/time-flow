import assert from "node:assert/strict";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DEFAULT_TIMER_CUSTOMIZATION } from "@timeflow/shared";
import { renderTimerVideo } from "@timeflow/renderer";

async function main() {
  const tmpRoot = await fsp.mkdtemp(path.join(os.tmpdir(), "timeflow-remotion-test-"));
  try {
    console.log("Testing Remotion 2s CIRCULAR 1080p render...");
    const res = await renderTimerVideo({
      jobId: "remotion-verify",
      userId: "verify-user",
      title: "Remotion 2s Test",
      durationSeconds: 2,
      style: "CIRCULAR",
      resolution: "1080p",
      aspectRatio: "16:9",
      fps: 24,
      bitrateKbps: 4000,
      strategy: "REMOTION",
      customization: {
        ...DEFAULT_TIMER_CUSTOMIZATION,
        showLabel: false,
        label: "",
      },
      audioSettings: {
        mode: "NONE",
        volume: 0.7,
        fadeInSeconds: 0,
        fadeOutSeconds: 0,
        bellAtEnd: false,
      },
      storageRoot: tmpRoot,
      customAudioAbsPath: null,
      onProgress: (pct, frame) => {
        if (pct % 25 === 0 || pct >= 99) {
          process.stdout.write(`  progress=${pct}% frame=${frame}\n`);
        }
      },
    });
    assert.equal(res.strategyUsed, "REMOTION");
    assert.equal(res.metadata.width, 1920);
    assert.equal(res.metadata.height, 1080);
    assert.equal(res.metadata.codec, "h264");
    assert.ok(fs.existsSync(res.absoluteFilePath));
    console.log("✔ Remotion 2s render & ffprobe validation PASSED:", res.metadata);
  } finally {
    await fsp.rm(tmpRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("Remotion test failed:", err);
  process.exit(1);
});
