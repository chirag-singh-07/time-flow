import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const PORT = 3013;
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

    const capsRes = await fetch(`${BASE_URL}/api/system/capabilities`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(capsRes.status, 200);
    const caps = await capsRes.json();
    assert.equal(caps.ffmpegAvailable, true);
    assert.equal(caps.ffprobeAvailable, true);
    console.log("✔ Capabilities:", caps.selectedEncoder, "queueMode=", caps.queueMode);

    const timersRes = await fetch(`${BASE_URL}/api/timers`, {
      headers: { Cookie: cookieHeader },
    });
    const timers = (await timersRes.json()).timers;
    assert.ok(timers.length > 0);

    // Enqueue a 3-second MP4 render via background worker
    const createRes = await fetch(`${BASE_URL}/api/render-jobs`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        timerConfigId: timers[0].id,
        title: "Phase 3 E2E Render",
        durationOverrideSeconds: 3,
        resolution: "1080p",
        aspectRatio: "16:9",
        fps: 30,
        bitrateKbps: 4000,
        strategy: "FFMPEG_FAST_PATH",
      }),
    });
    assert.equal(createRes.status, 201);
    const job = (await createRes.json()).job;
    console.log("✔ Enqueued render job:", job.id);

    // Poll render job until COMPLETED (max 90s)
    let completedJob = null;
    const pollStart = Date.now();
    while (Date.now() - pollStart < 90000) {
      const listRes = await fetch(`${BASE_URL}/api/render-jobs`, {
        headers: { Cookie: cookieHeader },
      });
      const listData = await listRes.json();
      const found = listData.jobs.find((j) => j.id === job.id);
      if (found?.status === "COMPLETED") {
        completedJob = found;
        break;
      }
      if (found?.status === "FAILED") {
        throw new Error(`Render job failed: ${found.errorMessage}`);
      }
      await new Promise((r) => setTimeout(r, 1000));
    }
    assert.ok(completedJob?.video?.id, "Expected completed job with video record");
    console.log(
      `✔ Worker rendered MP4: ${completedJob.video.fileSizeBytes} bytes, codec=${completedJob.video.codec}`
    );

    // Verify MP4 download endpoint returns real MP4 bytes
    const dlRes = await fetch(
      `${BASE_URL}/api/videos/${completedJob.video.id}/download?download=1`,
      { headers: { Cookie: cookieHeader } }
    );
    assert.equal(dlRes.status, 200);
    assert.equal(dlRes.headers.get("content-type"), "video/mp4");
    const mp4Buf = Buffer.from(await dlRes.arrayBuffer());
    assert.ok(mp4Buf.length > 10000);
    assert.ok(mp4Buf.subarray(4, 8).toString("ascii") === "ftyp", "Expected MP4 ftyp header");
    console.log("✔ Downloaded valid MP4 file with ftyp header");

    // Clean up test render job & MP4 file
    const delRes = await fetch(`${BASE_URL}/api/render-jobs/${job.id}`, {
      method: "DELETE",
      headers: { Cookie: cookieHeader },
    });
    assert.equal(delRes.status, 200);
    console.log("✔ Cleaned up test render job and MP4");

    console.log("\nAll Phase 3 live E2E checks PASSED!");
  } catch (err) {
    console.error("Phase 3 smoke test failed:", err);
    console.error("Logs:\n", logs);
    process.exitCode = 1;
  } finally {
    killTree(server);
    killTree(worker);
  }
}

main();
