import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const PORT = 3011;
const BASE_URL = `http://127.0.0.1:${PORT}`;

async function waitForHealth(timeoutMs = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE_URL}/api/health`);
      if (res.ok) {
        return await res.json();
      }
    } catch {
      // server still booting
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("Timed out waiting for Next.js server health check");
}

async function main() {
  const isWin = process.platform === "win32";
  const server = spawn(
    isWin ? "cmd.exe" : "npm",
    isWin
      ? ["/c", "npm", "run", "start", "--workspace=@timeflow/web", "--", "-p", String(PORT)]
      : ["run", "start", "--workspace=@timeflow/web", "--", "-p", String(PORT)],
    {
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PORT: String(PORT) },
    }
  );

  let serverLogs = "";
  server.stdout.on("data", (d) => (serverLogs += d.toString()));
  server.stderr.on("data", (d) => (serverLogs += d.toString()));

  try {
    const health = await waitForHealth();
    assert.equal(health.status, "ok");
    assert.equal(health.database, "connected");
    console.log("✔ /api/health connected to NeonDB");

    // 1. Unauthenticated request blocked
    const unauthRes = await fetch(`${BASE_URL}/api/timers`);
    assert.equal(unauthRes.status, 401);
    console.log("✔ Unauthenticated /api/timers rejected with 401");

    // 2. Login with seeded studio account
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: "studio@timeflow.local",
        password: "TimeFlow2026!",
      }),
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers.get("set-cookie");
    assert.ok(setCookie, "Expected session cookie");
    const cookieHeader = setCookie.split(";")[0];
    console.log("✔ Authenticated with seeded user and received HTTP-only JWT cookie");

    // 3. Dashboard API returns DB-backed counts
    const dashRes = await fetch(`${BASE_URL}/api/dashboard`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.ok(dash.totals.savedTimerConfigs >= 3);
    console.log(`✔ /api/dashboard returned ${dash.totals.savedTimerConfigs} saved configs`);

    // 4. Templates API returns seeded templates
    const tplRes = await fetch(`${BASE_URL}/api/templates`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(tplRes.status, 200);
    const tpls = await tplRes.json();
    assert.ok(tpls.templates.length >= 8);
    console.log(`✔ /api/templates returned ${tpls.templates.length} templates`);

    // 5. Create + fetch + delete TimerConfiguration in NeonDB
    const createRes = await fetch(`${BASE_URL}/api/timers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader,
      },
      body: JSON.stringify({
        name: "Smoke Test 5m Timer",
        description: "Automated Phase 1 verification",
        durationSeconds: 300,
        style: "NEON",
        resolution: "1080p",
        aspectRatio: "16:9",
        fps: 30,
        customization: {
          fontFamily: "JetBrains Mono",
          fontSize: 120,
          fontWeight: "700",
          textColor: "#FFFFFF",
          accentColor: "#38BDF8",
          backgroundColor: "#07080D",
          backgroundType: "SOLID",
          gradientFrom: "#090B14",
          gradientTo: "#131836",
          gradientAngle: 135,
          backgroundImageUrl: "",
          borderRadius: 24,
          clockScale: 1,
          alignment: "CENTER",
          animationStyle: "SMOOTH",
          showProgressBar: false,
          showCircularProgress: false,
          glowIntensity: 50,
          shadowIntensity: 20,
          showDateTime: false,
          introAnimation: "FADE",
          endingAnimation: "PULSE",
          label: "SMOKE TEST",
        },
        audioSettings: {
          mode: "NONE",
          volume: 0.7,
          fadeInSeconds: 1,
          fadeOutSeconds: 2,
          bellAtEnd: true,
        },
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.ok(created.timer?.id);
    console.log("✔ Created timer configuration in NeonDB:", created.timer.id);

    const delRes = await fetch(`${BASE_URL}/api/timers/${created.timer.id}`, {
      method: "DELETE",
      headers: { Cookie: cookieHeader },
    });
    assert.equal(delRes.status, 200);
    console.log("✔ Deleted test timer configuration cleanly");

    console.log("\nAll Phase 1 live E2E smoke checks PASSED!");
  } catch (err) {
    console.error("Smoke test failed:", err);
    console.error("Server logs:\n", serverLogs);
    process.exitCode = 1;
  } finally {
    if (isWin && server.pid) {
      spawn("taskkill", ["/pid", String(server.pid), "/f", "/t"]);
    } else {
      server.kill("SIGTERM");
    }
  }
}

main();
