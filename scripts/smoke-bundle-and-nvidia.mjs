import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const PORT = 3017;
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

    const settingsRes = await fetch(`${BASE_URL}/api/settings`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(settingsRes.status, 200);
    const settingsData = await settingsRes.json();
    assert.equal(typeof settingsData.settings.hasNvidiaKey, "boolean");
    console.log("✔ Settings includes hasNvidiaKey flag:", settingsData.settings.hasNvidiaKey);

    const timers = (
      await (await fetch(`${BASE_URL}/api/timers`, { headers: { Cookie: cookieHeader } })).json()
    ).timers;
    assert.ok(timers.length > 0);

    // 1. Render a 2s video
    const renderRes = await fetch(`${BASE_URL}/api/render-jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        timerConfigId: timers[0].id,
        title: "Bundle Export Test",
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
    assert.ok(videoId);

    // 2. Generate Playwright thumbnail
    const thumbRes = await fetch(`${BASE_URL}/api/thumbnails`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        videoId,
        templateName: "modern-bold",
        titleText: "2 SECOND TEST",
        subtitleText: "Bundle Check",
        styleConfig: {
          backgroundFrom: "#090B14",
          backgroundTo: "#181E3A",
          accentColor: "#6366F1",
          textColor: "#FFFFFF",
          brandText: "TIMEFLOW",
          durationBadgeText: "00:02",
          showDurationBadge: true,
          glowIntensity: 40,
        },
      }),
    });
    assert.equal(thumbRes.status, 201);

    // 3. Test metadata generate endpoint (with NVIDIA provider requested — uses NVIDIA if key set, else clean fallback)
    const metaGenRes = await fetch(`${BASE_URL}/api/metadata/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        videoId,
        themeHint: "Deep Work",
        useAi: true,
        provider: "NVIDIA",
      }),
    });
    assert.equal(metaGenRes.status, 200);
    const sug = (await metaGenRes.json()).suggestions;
    console.log("✔ Metadata generated via:", sug.modelUsed);

    await fetch(`${BASE_URL}/api/metadata`, {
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

    // 4. Download complete ZIP bundle (MP4 + Thumbnail PNG + Metadata JSON/TXT)
    const bundleRes = await fetch(`${BASE_URL}/api/videos/${videoId}/bundle`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(bundleRes.status, 200);
    assert.equal(bundleRes.headers.get("content-type"), "application/zip");
    const disp = bundleRes.headers.get("content-disposition") || "";
    const slugMatch = disp.match(/filename="(.+)-bundle\.zip"/);
    assert.ok(slugMatch?.[1], `Expected bundle filename header, got: ${disp}`);
    const slug = slugMatch[1];

    const zipBuf = Buffer.from(await bundleRes.arrayBuffer());
    assert.equal(zipBuf.subarray(0, 4).toString("hex"), "504b0304", "Expected PK ZIP header");
    assert.ok(zipBuf.includes(Buffer.from(`${slug}.mp4`)));
    assert.ok(zipBuf.includes(Buffer.from(`${slug}-thumbnail.png`)));
    assert.ok(zipBuf.includes(Buffer.from(`${slug}-metadata.json`)));
    assert.ok(zipBuf.includes(Buffer.from(`${slug}-metadata.txt`)));
    console.log(`✔ Downloaded complete ZIP bundle (${zipBuf.length} bytes, slug=${slug}) containing MP4, PNG, JSON, and TXT`);

    // 5. Cleanup
    await fetch(`${BASE_URL}/api/videos/${videoId}`, {
      method: "DELETE",
      headers: { Cookie: cookieHeader },
    });
    await fetch(`${BASE_URL}/api/render-jobs/${jobId}`, {
      method: "DELETE",
      headers: { Cookie: cookieHeader },
    });
    console.log("✔ Cleaned up test artifacts");
  } catch (err) {
    console.error("Bundle + NVIDIA E2E test failed:", err);
    console.error("Logs:\n", logs);
    process.exitCode = 1;
  } finally {
    killTree(server);
    killTree(worker);
  }
}

main();
