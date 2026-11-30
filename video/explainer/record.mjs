// Record the PolicyPulse explainer silently with Playwright Chromium.
//
// The HTML clocks itself (window.__done fires at the end of the last scene),
// so this script only waits for the page and closes the context. Playwright
// writes a .webm; the narration is muxed later with VLC (see README.md).
//
// Usage: node record.mjs [--seconds 302]

import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { mkdirSync, readdirSync, renameSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const rawDir = path.join(here, "raw");
mkdirSync(rawDir, { recursive: true });

const args = process.argv.slice(2);
const secondsArg = args.indexOf("--seconds");
const MAX_WAIT = secondsArg >= 0 ? Number(args[secondsArg + 1]) : 302;

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1,
  recordVideo: { dir: rawDir, size: { width: 1280, height: 720 } },
});
const page = await context.newPage();

const errors = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
page.on("pageerror", (e) => errors.push(String(e)));

const url = pathToFileURL(path.join(here, "index.html")).href;
await page.goto(url, { waitUntil: "load" });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 15000 });
const manifest = await page.evaluate(() => window.__manifest);
console.log(`manifest: total=${manifest.total}s scenes=${manifest.durations.length}`);

const started = Date.now();
await page.waitForFunction(() => window.__done === true, null, { timeout: (MAX_WAIT + 20) * 1000 });
const elapsed = (Date.now() - started) / 1000;
console.log(`page completed in ${elapsed.toFixed(1)}s`);

// Hold the final frame briefly so the last caption is readable.
await page.waitForTimeout(1500);

const video = page.video();
await context.close();
await browser.close();

const tmpPath = await video.path();
const finalPath = path.join(rawDir, "explainer-silent.webm");
renameSync(tmpPath, finalPath);
const { size } = statSync(finalPath);
console.log(`video: ${finalPath} (${(size / 1024 / 1024).toFixed(1)} MB)`);
console.log(`errors: ${errors.length ? errors.join(" | ") : "none"}`);
