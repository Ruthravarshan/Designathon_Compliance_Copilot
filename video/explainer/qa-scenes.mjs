import { chromium } from "playwright";
import { pathToFileURL } from "node:url";
import { mkdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve("D:/Designathon_Compliance_Copilot/video/explainer");
const outDir = path.join(root, "qa");
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({
  viewport: { width: 1280, height: 720 },
  deviceScaleFactor: 1,
});
const errors = [];
page.on("console", (m) => {
  if (m.type() === "error") errors.push(m.text());
});
page.on("pageerror", (e) => errors.push(String(e)));

await page.goto(pathToFileURL(path.join(root, "index.html")).href, { waitUntil: "load" });
await page.waitForFunction(() => window.__ready === true, null, { timeout: 15000 });
await page.evaluate(() => document.fonts.ready);

const manifest = await page.evaluate(() => window.__manifest);
console.log("manifest", JSON.stringify(manifest));

for (let i = 0; i < manifest.starts.length; i++) {
  const t = manifest.starts[i] + Math.min(2, manifest.durations[i] / 3);
  await page.evaluate((s) => window.__seek(s), t);
  await page.waitForTimeout(450);
  const file = path.join(outDir, `scene-${String(i + 1).padStart(2, "0")}.png`);
  await page.screenshot({ path: file });
  // crude overflow check: report any text node clipped by a fixed-height box
  const clipped = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll(".scene.active *")) {
      if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
        const st = getComputedStyle(el);
        if (st.overflow !== "visible" && st.textOverflow !== "ellipsis") {
          out.push(`${el.className || el.tagName}: ${el.scrollWidth}>${el.clientWidth}`);
        }
      }
    }
    return out.slice(0, 8);
  });
  console.log(
    `scene ${i + 1}: t=${t.toFixed(1)} clipped=${clipped.length ? clipped.join(" | ") : "none"}`,
  );
}

console.log("errors", errors.length ? errors : "none");
await browser.close();
