import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const PORT = 3012;
const BASE_URL = `http://127.0.0.1:${PORT}`;

function createTinyWavBuffer() {
  // Minimal 44-byte WAV header + 100 PCM silence samples
  const numSamples = 100;
  const buf = Buffer.alloc(44 + numSamples * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + numSamples * 2, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(8000, 24);
  buf.writeUInt32LE(16000, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(numSamples * 2, 40);
  return buf;
}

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

  let logs = "";
  server.stdout.on("data", (d) => (logs += d.toString()));
  server.stderr.on("data", (d) => (logs += d.toString()));

  try {
    await waitForHealth();
    console.log("✔ Server healthy");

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

    // 1. Verify all 28 seeded system templates across 7 categories
    const tplRes = await fetch(`${BASE_URL}/api/templates`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(tplRes.status, 200);
    const tplData = await tplRes.json();
    const systemTpls = tplData.templates.filter((t) => t.isSystem);
    assert.ok(systemTpls.length >= 28, `Expected >=28 system templates, got ${systemTpls.length}`);
    const categories = new Set(systemTpls.map((t) => t.category));
    assert.equal(categories.size, 7);
    console.log(`✔ Verified ${systemTpls.length} system templates across all 7 categories`);

    // 2. Verify system template cannot be deleted
    const sysDelRes = await fetch(`${BASE_URL}/api/templates/${systemTpls[0].id}`, {
      method: "DELETE",
      headers: { Cookie: cookieHeader },
    });
    assert.equal(sysDelRes.status, 404);
    console.log("✔ System template protected from deletion");

    // 3. Create, update, and delete custom template
    const createTplRes = await fetch(`${BASE_URL}/api/templates`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({
        name: "Phase 2 E2E Custom Template",
        description: "Test template",
        category: "STUDY",
        style: "FUTURISTIC",
        customization: systemTpls[0].customization,
      }),
    });
    assert.equal(createTplRes.status, 201);
    const createdTpl = (await createTplRes.json()).template;
    console.log("✔ Created custom template:", createdTpl.id);

    const patchTplRes = await fetch(`${BASE_URL}/api/templates/${createdTpl.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader },
      body: JSON.stringify({ name: "Phase 2 E2E Updated" }),
    });
    assert.equal(patchTplRes.status, 200);
    assert.equal((await patchTplRes.json()).template.name, "Phase 2 E2E Updated");
    console.log("✔ Updated custom template");

    const delTplRes = await fetch(`${BASE_URL}/api/templates/${createdTpl.id}`, {
      method: "DELETE",
      headers: { Cookie: cookieHeader },
    });
    assert.equal(delTplRes.status, 200);
    console.log("✔ Deleted custom template");

    // 4. Upload, stream, and delete custom WAV audio asset
    const formData = new FormData();
    formData.append(
      "file",
      new Blob([createTinyWavBuffer()], { type: "audio/wav" }),
      "test-chime.wav"
    );
    formData.append("name", "E2E Test Chime");

    const uploadRes = await fetch(`${BASE_URL}/api/audio`, {
      method: "POST",
      headers: { Cookie: cookieHeader },
      body: formData,
    });
    assert.equal(uploadRes.status, 201);
    const asset = (await uploadRes.json()).asset;
    console.log("✔ Uploaded custom WAV audio asset:", asset.id);

    const streamRes = await fetch(`${BASE_URL}/api/audio/file/${asset.id}`, {
      headers: { Cookie: cookieHeader },
    });
    assert.equal(streamRes.status, 200);
    const streamedBuf = Buffer.from(await streamRes.arrayBuffer());
    assert.equal(streamedBuf.length, 244);
    console.log("✔ Streamed uploaded audio asset from disk (244 bytes)");

    const delAudioRes = await fetch(`${BASE_URL}/api/audio/${asset.id}`, {
      method: "DELETE",
      headers: { Cookie: cookieHeader },
    });
    assert.equal(delAudioRes.status, 200);
    console.log("✔ Deleted uploaded audio asset cleanly");

    console.log("\nAll Phase 2 E2E checks PASSED!");
  } catch (err) {
    console.error("Phase 2 smoke test failed:", err);
    console.error("Server logs:\n", logs);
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
