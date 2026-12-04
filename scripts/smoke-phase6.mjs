import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const PORT = 3016;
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

  let logs = "";
  server.stdout.on("data", (d) => (logs += `[web] ${d}`));
  server.stderr.on("data", (d) => (logs += `[web-err] ${d}`));

  try {
    await waitForHealth();
    console.log("✔ Web server started");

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

    // 1. Channels status endpoint
    const chRes = await fetch(`${BASE_URL}/api/channels`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(chRes.status, 200);
    const chData = await chRes.json();
    assert.equal(typeof chData.oauthConfigured, "boolean");
    assert.ok(Array.isArray(chData.channels));
    console.log("✔ /api/channels responded cleanly (oauthConfigured=" + chData.oauthConfigured + ")");

    // 2. OAuth start without env credentials redirects cleanly (no fake OAuth bypass)
    if (!chData.oauthConfigured) {
      const oauthRes = await fetch(`${BASE_URL}/api/youtube/oauth/start`, {
        headers: { Cookie: cookieHeader },
        redirect: "manual",
      });
      assert.ok(oauthRes.status === 307 || oauthRes.status === 302);
      assert.ok(oauthRes.headers.get("location")?.includes("oauth_not_configured"));
      console.log("✔ /api/youtube/oauth/start safely guards missing OAuth credentials");
    }

    // 3. Uploads endpoint & non-existent channel rejection (no mock upload success)
    const upListRes = await fetch(`${BASE_URL}/api/uploads`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(upListRes.status, 200);

    const badUploadRes = await fetch(`${BASE_URL}/api/uploads`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        videoId: "nonexistent-video",
        channelId: "nonexistent-channel",
        visibility: "PRIVATE",
      }),
    });
    assert.equal(badUploadRes.status, 404);
    console.log("✔ /api/uploads rejects invalid video/channel cleanly without mock responses");

    console.log("\nAll Phase 6 live E2E checks PASSED!");
  } catch (err) {
    console.error("Phase 6 smoke test failed:", err);
    console.error("Logs:\n", logs);
    process.exitCode = 1;
  } finally {
    killTree(server);
  }
}

main();
