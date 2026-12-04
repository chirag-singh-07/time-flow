import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const PORT = 3015;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function waitForHealth(timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) return await res.json();
    } catch {
      // booting
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Timed out waiting for server health");
}

function killTree(child) {
  if (!child?.pid) return;
  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(child.pid), "/f", "/t"]);
  } else {
    child.kill("SIGTERM");
  }
}

async function main() {
  const isWin = process.platform === "win32";
  const server = spawn(
    isWin ? "cmd.exe" : "npm",
    isWin
      ? ["/c", "npm", "run", "start", "--workspace=@timeflow/web", "--", "-p", String(PORT)]
      : ["run", "start", "--workspace=@timeflow/web", "--", "-p", String(PORT)],
    { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PORT: String(PORT) } }
  );

  const worker = spawn(
    isWin ? "cmd.exe" : "npm",
    isWin ? ["/c", "npm", "run", "start", "--workspace=@timeflow/worker"] : ["run", "start", "--workspace=@timeflow/worker"],
    { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env } }
  );

  let logs = "";
  server.stdout.on("data", (d) => (logs += `[web] ${d}`));
  server.stderr.on("data", (d) => (logs += `[web-err] ${d}`));
  worker.stdout.on("data", (d) => (logs += `[worker] ${d}`));
  worker.stderr.on("data", (d) => (logs += `[worker-err] ${d}`));

  try {
    await waitForHealth();
    console.log("✔ Web server & worker started");

    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "studio@timeflow.local",
        password: "TimeFlow2026!",
      }),
    });
    assert.equal(loginRes.status, 200);
    const cookieHeader = loginRes.headers.get("set-cookie").split(";")[0];

    const timers = (
      await (await fetch(`${BASE_URL}/api/timers`, { headers: { Cookie: cookieHeader } })).json()
    ).timers;
    assert.ok(timers.length > 0);

    // 1. Render a 2s test video
    const renderRes = await fetch(`${BASE_URL}/api/render-jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        timerConfigId: timers[0].id,
        title: "Phase 5 Packaging Test",
        durationOverrideSeconds: 2,
        resolution: "1080p",
        aspectRatio: "16:9",
        fps: 24,
        bitrateKbps: 3000,
        strategy: "FFMPEG_FAST_PATH",
      }),
    });
    assert.equal(renderRes.status, 201);
    const jobId = (await renderRes.json()).job.id;

    let videoId = null;
    const start = Date.now();
    while (Date.now() - start < 60000) {
      const list = (
        await (await fetch(`${BASE_URL}/api/render-jobs`, { headers: { Cookie: cookieHeader } })).json()
      ).jobs;
      const found = list.find((j) => j.id === jobId);
      if (found?.status === "COMPLETED" && found.video?.id) {
        videoId = found.video.id;
        break;
      }
      if (found?.status === "FAILED") throw new Error(found.errorMessage);
      await new Promise((r) => setTimeout(r, 1200));
    }
    assert.ok(videoId, "Expected rendered videoId");
    console.log("✔ Rendered test video:", videoId);

    // 2. Generate 1280x720 PNG thumbnail via Playwright
    const thumbRes = await fetch(`${BASE_URL}/api/thumbnails`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        videoId,
        templateName: "neon-glow",
        titleText: "10 MINUTE TIMER",
        subtitleText: "Full Screen Countdown",
        styleConfig: {
          backgroundFrom: "#040814",
          backgroundTo: "#0C1E3E",
          accentColor: "#38BDF8",
          textColor: "#F0F9FF",
          brandText: "TIMEFLOW STUDIO",
          durationBadgeText: "10:00",
          showDurationBadge: true,
          glowIntensity: 50,
        },
      }),
    });
    assert.equal(thumbRes.status, 201);
    const thumb = (await thumbRes.json()).thumbnail;
    assert.equal(thumb.width, 1280);
    assert.equal(thumb.height, 720);
    console.log("✔ Generated Playwright 1280x720 thumbnail:", thumb.id);

    const imgRes = await fetch(`${BASE_URL}/api/thumbnails/${thumb.id}/image`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(imgRes.status, 200);
    const pngBuf = Buffer.from(await imgRes.arrayBuffer());
    assert.equal(pngBuf.subarray(0, 4).toString("hex"), "89504e47");
    console.log(`✔ Verified PNG magic bytes (${pngBuf.length} bytes)`);

    // 3. Generate & save SEO metadata
    const genMetaRes = await fetch(`${BASE_URL}/api/metadata/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        videoId,
        themeHint: "Deep Work",
        useAi: false,
        provider: "RULE_BASED",
      }),
    });
    assert.equal(genMetaRes.status, 200);
    const sug = (await genMetaRes.json()).suggestions;
    assert.ok(sug.titleSuggestions.length >= 3);

    const saveMetaRes = await fetch(`${BASE_URL}/api/metadata`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        videoId,
        title: sug.title,
        description: sug.description,
        tags: sug.tags,
        hashtags: sug.hashtags,
        categoryId: sug.categoryId,
        playlistSuggestion: sug.playlistSuggestion,
        aiGenerated: sug.aiGenerated,
        modelUsed: sug.modelUsed,
      }),
    });
    assert.equal(saveMetaRes.status, 201);
    console.log("✔ Generated and saved YouTube metadata to NeonDB");

    // 4. Verify Video Library API links thumbnail + metadata
    const libRes = await fetch(`${BASE_URL}/api/videos`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(libRes.status, 200);
    const libVideos = (await libRes.json()).videos;
    const target = libVideos.find((v) => v.id === videoId);
    assert.ok(target);
    assert.equal(target.thumbnails.length, 1);
    assert.ok(target.metadata?.title);
    console.log("✔ Verified Video Library linkage (video + thumbnail + metadata)");

    // 5. Cleanup
    await fetch(`${BASE_URL}/api/videos/${videoId}`, {
      method: "DELETE",
      headers: { Cookie: cookieHeader },
    });
    await fetch(`${BASE_URL}/api/render-jobs/${jobId}`, {
      method: "DELETE",
      headers: { Cookie: cookieHeader },
    });
    console.log("✔ Cleaned up test video, thumbnail, metadata, and render job");

    console.log("\nAll Phase 5 live E2E checks PASSED!");
  } catch (err) {
    console.error("Phase 5 smoke test failed:", err);
    console.error("Logs:\n", logs);
    process.exitCode = 1;
  } finally {
    killTree(server);
    killTree(worker);
  }
}

main();
