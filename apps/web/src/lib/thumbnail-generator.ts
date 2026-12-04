import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright-core";
import { buildThumbnailHtml, type ThumbnailStyleConfig } from "@timeflow/shared";

function findChromiumExecutable(): string {
  if (
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH &&
    fs.existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH)
  ) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  }

  const candidates =
    process.platform === "win32"
      ? [
          "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
          "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
          "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
        ]
      : [
          "/usr/bin/chromium",
          "/usr/bin/chromium-browser",
          "/usr/bin/google-chrome",
        ];

  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) {
    throw new Error(
      "No Chromium/Chrome/Edge executable found. Set PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH."
    );
  }
  return found;
}

export async function renderThumbnailPng(input: {
  outputPath: string;
  templateName: string;
  titleText: string;
  subtitleText?: string;
  styleConfig: ThumbnailStyleConfig;
}): Promise<number> {
  const html = buildThumbnailHtml({
    templateName: input.templateName,
    titleText: input.titleText,
    subtitleText: input.subtitleText,
    styleConfig: input.styleConfig,
  });

  await fsp.mkdir(path.dirname(input.outputPath), { recursive: true });
  const executablePath = findChromiumExecutable();

  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox", "--disable-gpu"],
  });

  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
    });
    await page.setContent(html, { waitUntil: "load" });
    await page.screenshot({ path: input.outputPath, type: "png" });
  } finally {
    await browser.close();
  }

  const stat = await fsp.stat(input.outputPath);
  if (stat.size <= 0) {
    throw new Error("Generated thumbnail PNG is empty");
  }
  return stat.size;
}
