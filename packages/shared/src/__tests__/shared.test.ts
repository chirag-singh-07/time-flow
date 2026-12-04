import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  SAMPLE_BATCH_CSV,
  buildRuleBasedMetadataSuggestions,
  buildThumbnailHtml,
  calculateRemainingSeconds,
  computeFrameTransforms,
  computeTotalFrames,
  decryptSecret,
  encryptSecret,
  formatCountdown,
  formatHumanDurationLabel,
  getRenderDimensions,
  parseBatchCsv,
  parseDurationText,
} from "../index.js";
import { buildContentRangeHeader, buildGoogleOAuthUrl } from "../youtube.js";

describe("shared deterministic timer math", () => {
  it("computes exact frame counts for 10m, 1h, and 24h at 30fps", () => {
    assert.equal(computeTotalFrames(600, 30), 18000);
    assert.equal(computeTotalFrames(3600, 30), 108000);
    assert.equal(computeTotalFrames(86400, 30), 2592000);
  });

  it("calculates deterministic remaining seconds without drift", () => {
    assert.equal(calculateRemainingSeconds(600, 0, 30), 600);
    assert.equal(calculateRemainingSeconds(600, 30, 30), 599);
    assert.equal(calculateRemainingSeconds(600, 17999, 30), 1);
    assert.equal(calculateRemainingSeconds(600, 18000, 30), 0);
    assert.equal(calculateRemainingSeconds(86400, 2592000, 30), 0);
  });

  it("formats MM:SS and HH:MM:SS cleanly", () => {
    assert.equal(formatCountdown(599).formatted, "09:59");
    assert.equal(formatCountdown(3661).formatted, "01:01:01");
    assert.equal(formatCountdown(59, true).formatted, "00:00:59");
  });

  it("computes render dimensions for 16:9, 9:16, and 1:1", () => {
    assert.deepEqual(getRenderDimensions("1080p", "16:9"), { width: 1920, height: 1080 });
    assert.deepEqual(getRenderDimensions("4K", "16:9"), { width: 3840, height: 2160 });
    assert.deepEqual(getRenderDimensions("1080p", "9:16"), { width: 1080, height: 1920 });
    assert.deepEqual(getRenderDimensions("1080p", "1:1"), { width: 1080, height: 1080 });
  });

  it("computes deterministic intro and ending frame transforms", () => {
    const start = computeFrameTransforms({
      durationSeconds: 60,
      frameIndex: 0,
      fps: 30,
      animationStyle: "PULSE",
      introAnimation: "SCALE",
      endingAnimation: "FLASH",
    });
    assert.equal(start.opacity, 0);
    assert.equal(start.scale, 0.84);

    const mid = computeFrameTransforms({
      durationSeconds: 60,
      frameIndex: 900,
      fps: 30,
      animationStyle: "NONE",
      introAnimation: "SCALE",
      endingAnimation: "FLASH",
    });
    assert.equal(mid.opacity, 1);
    assert.equal(mid.scale, 1);
    assert.equal(mid.flashOpacity, 0);
  });
});

describe("shared secret encryption", () => {
  it("round-trips encrypted OAuth tokens with AES-256-GCM", () => {
    const key = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
    const token = "ya29.a0AfH6SMBx-secret-oauth-token";
    const encrypted = encryptSecret(token, key);
    assert.notEqual(encrypted, token);
    assert.equal(decryptSecret(encrypted, key), token);
  });
});

describe("batch duration and CSV parsing", () => {
  it("parses unit strings, colons, and numeric seconds", () => {
    assert.equal(parseDurationText("30s"), 30);
    assert.equal(parseDurationText("25m"), 1500);
    assert.equal(parseDurationText("24h"), 86400);
    assert.equal(parseDurationText("01:30:00"), 5400);
    assert.equal(parseDurationText("05:30"), 330);
    assert.equal(parseDurationText("invalid"), null);
  });

  it("parses the sample batch CSV cleanly", () => {
    const parsed = parseBatchCsv(SAMPLE_BATCH_CSV);
    assert.equal(parsed.errors.length, 0);
    assert.equal(parsed.rows.length, 7);
    assert.equal(parsed.rows[2]?.resolution, "4K");
    assert.equal(parsed.rows[6]?.durationSeconds, 86400);
  });
});

describe("thumbnail HTML and metadata generation", () => {
  it("formats human duration labels and rule-based SEO metadata", () => {
    assert.equal(formatHumanDurationLabel(600).shortUpper, "10 MINUTE");
    assert.equal(formatHumanDurationLabel(86400).shortUpper, "24 HOUR");

    const meta = buildRuleBasedMetadataSuggestions({
      durationSeconds: 86400,
      style: "DIGITAL",
      resolution: "1080p",
    });
    assert.equal(meta.titleSuggestions.length, 4);
    assert.ok(meta.title.includes("24 Hour"));
    assert.ok(meta.hashtags.includes("#24HOURTimer"));
  });

  it("escapes HTML safely in 1280x720 thumbnail markup", () => {
    const html = buildThumbnailHtml({
      templateName: "modern-bold",
      titleText: "10 MINUTE <TIMER>",
      subtitleText: "Focus & Study",
      styleConfig: {
        backgroundFrom: "#090B14",
        backgroundTo: "#181E3A",
        accentColor: "#6366F1",
        textColor: "#FFFFFF",
        brandText: "TIMEFLOW",
        durationBadgeText: "10:00",
        showDurationBadge: true,
        glowIntensity: 45,
      },
    });
    assert.ok(html.includes("1280px"));
    assert.ok(html.includes("10 MINUTE &lt;TIMER&gt;"));
    assert.ok(!html.includes("<TIMER>"));
  });
});

describe("youtube oauth and resumable upload helpers", () => {
  it("builds valid Google OAuth consent URL with offline access and state", () => {
    const url = new URL(
      buildGoogleOAuthUrl({
        clientId: "test-client-id",
        redirectUri: "http://localhost:3000/api/youtube/callback",
        state: "csrf-state-123",
      })
    );
    assert.equal(url.origin, "https://accounts.google.com");
    assert.equal(url.searchParams.get("access_type"), "offline");
    assert.equal(url.searchParams.get("state"), "csrf-state-123");
    assert.ok(url.searchParams.get("scope")?.includes("youtube.upload"));
  });

  it("formats RFC Content-Range headers for resumable chunks", () => {
    assert.equal(buildContentRangeHeader(0, 5242879, 10000000), "bytes 0-5242879/10000000");
  });
});
