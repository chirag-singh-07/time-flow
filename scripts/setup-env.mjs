import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DEFAULT_DB_URL =
  'DATABASE_URL="postgres://postgres:postgres@localhost:5432/postgres?sslmode=disable&schema=public"';

const rootEnv = path.resolve(process.cwd(), ".env");
if (!fs.existsSync(rootEnv)) {
  const authSecret = randomBytes(32).toString("hex");
  const encryptionKey = randomBytes(32).toString("hex");
  const content = [
    DEFAULT_DB_URL,
    'REDIS_URL="redis://localhost:6379"',
    `AUTH_SECRET="${authSecret}"`,
    `ENCRYPTION_KEY="${encryptionKey}"`,
    'NEXT_PUBLIC_APP_URL="http://localhost:3000"',
    'STORAGE_ROOT="./storage"',
    'RENDER_CONCURRENCY="2"',
    'MAX_DURATION_SECONDS="86400"',
    'FFMPEG_PATH="ffmpeg"',
    'FFPROBE_PATH="ffprobe"',
    "",
  ].join("\n");
  fs.writeFileSync(rootEnv, content, "utf8");
  console.log("[setup-env] Created .env");
} else {
  const current = fs.readFileSync(rootEnv, "utf8");
  if (current.includes("localhost:5432/timeflow_studio")) {
    fs.writeFileSync(
      rootEnv,
      current.replace(/DATABASE_URL=.*/, DEFAULT_DB_URL),
      "utf8"
    );
    console.log("[setup-env] Updated DATABASE_URL in .env for local Prisma Postgres");
  }
}

for (const target of ["packages/db/.env", "apps/web/.env"]) {
  const targetPath = path.resolve(process.cwd(), target);
  fs.copyFileSync(rootEnv, targetPath);
  console.log(`[setup-env] Synced ${target}`);
}
