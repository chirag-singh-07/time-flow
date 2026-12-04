import type { NextConfig } from "next";
import fs from "node:fs";
import path from "node:path";

function loadRootEnv() {
  const rootEnvPath = path.resolve(process.cwd(), "../../.env");
  if (!fs.existsSync(rootEnvPath)) return;
  const content = fs.readFileSync(rootEnvPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadRootEnv();

const nextConfig: NextConfig = {
  transpilePackages: ["@timeflow/shared", "@timeflow/db"],
  serverExternalPackages: [
    "bcryptjs",
    "@prisma/client",
    "@remotion/bundler",
    "@remotion/renderer",
    "esbuild",
    "playwright-core",
    "archiver",
  ],
};

export default nextConfig;
