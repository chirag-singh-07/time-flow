import fs from "node:fs";
import path from "node:path";

export function loadWorkspaceEnv() {
  const candidates = [
    path.resolve(process.cwd(), ".env"),
    path.resolve(process.cwd(), "../../.env"),
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const content = fs.readFileSync(envPath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIdx = trimmed.indexOf("=");
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
    break;
  }
}

export function getWorkerStorageRoot(): string {
  const configured = process.env.STORAGE_ROOT || "./storage";
  if (path.isAbsolute(configured)) return configured;
  const fromRoot = path.resolve(process.cwd(), "../../", configured);
  if (fs.existsSync(path.dirname(fromRoot))) return fromRoot;
  return path.resolve(process.cwd(), configured);
}
