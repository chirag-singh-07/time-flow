import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const PORT = 3014;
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

    const tplRes = await fetch(`${BASE_URL}/api/templates`, {
      headers: { Cookie: cookieHeader },
    });
    const templates = (await tplRes.json()).templates;
    const minimalTpl = templates.find((t) => t.name === "Pure Black") ?? templates[0];

    // 1. Create a 2-item batch
    const createRes = await fetch(`${BASE_URL}/api/batches`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        name: "Phase 4 E2E Batch",
        sourceType: "CSV",
        concurrency: 2,
        items: [
          {
            title: "Batch Item 1 (2s)",
            durationSeconds: 2,
            templateId: minimalTpl.id,
            style: "MINIMAL",
            resolution: "1080p",
            aspectRatio: "16:9",
            fps: 24,
            bitrateKbps: 3000,
            strategy: "FFMPEG_FAST_PATH",
            showLabel: false,
            label: "",
          },
          {
            title: "Batch Item 2 (2s)",
            durationSeconds: 2,
            templateId: minimalTpl.id,
            style: "DIGITAL",
            resolution: "1080p",
            aspectRatio: "16:9",
            fps: 24,
            bitrateKbps: 3000,
            strategy: "FFMPEG_FAST_PATH",
            showLabel: false,
            label: "",
          },
        ],
      }),
    });
    assert.equal(createRes.status, 201);
    const createdBatch = (await createRes.json()).batch;
    assert.equal(createdBatch.totalItems, 2);
    console.log("✔ Created 2-item batch:", createdBatch.id);

    // 2. Test Pause & Resume
    const pauseRes = await fetch(`${BASE_URL}/api/batches/${createdBatch.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({ action: "PAUSE" }),
    });
    assert.equal(pauseRes.status, 200);
    console.log("✔ Paused batch queue");

    const resumeRes = await fetch(`${BASE_URL}/api/batches/${createdBatch.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({ action: "RESUME" }),
    });
    assert.equal(resumeRes.status, 200);
    console.log("✔ Resumed batch queue");

    // 3. Poll until both batch items complete (max 90s)
    let finishedBatch = null;
    const start = Date.now();
    while (Date.now() - start < 90000) {
      const listRes = await fetch(`${BASE_URL}/api/batches`, {
        headers: { Cookie: cookieHeader },
      });
      const listData = await listRes.json();
      const found = listData.batches.find((b) => b.id === createdBatch.id);
      if (found?.status === "COMPLETED" && found.completedItems === 2) {
        finishedBatch = found;
        break;
      }
      if (found?.status === "FAILED") {
        throw new Error("Batch failed unexpectedly");
      }
      await new Promise((r) => setTimeout(r, 1500));
    }
    assert.ok(finishedBatch, "Expected batch to complete both items");
    assert.ok(finishedBatch.renderJobs.every((j) => j.video?.id));
    console.log("✔ Worker rendered both batch MP4s concurrently");

    // 4. Clean up test batch and generated timer configs
    const delBatchRes = await fetch(`${BASE_URL}/api/batches/${createdBatch.id}`, {
      method: "DELETE",
      headers: { Cookie: cookieHeader },
    });
    assert.equal(delBatchRes.status, 200);
    for (const j of finishedBatch.renderJobs) {
      await fetch(`${BASE_URL}/api/timers/${j.timerConfigId}`, {
        method: "DELETE",
        headers: { Cookie: cookieHeader },
      });
    }
    console.log("✔ Cleaned up test batch, MP4s, and temporary timer configs");
    console.log("\nAll Phase 4 live E2E checks PASSED!");
  } catch (err) {
    console.error("Phase 4 smoke test failed:", err);
    console.error("Logs:\n", logs);
    process.exitCode = 1;
  } finally {
    killTree(server);
    killTree(worker);
  }
}

main();
