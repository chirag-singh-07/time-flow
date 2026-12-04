import path from "node:path";

/**
 * Resolves the local storage root directory for media outputs (audio, videos, thumbnails).
 */
export function getStorageRoot(): string {
  const configured = process.env.STORAGE_ROOT || "./storage";
  if (path.isAbsolute(configured)) {
    return configured;
  }
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), "../../", configured);
}
