// Measure how much footage Chromium recorded before the page clock started.
//
// recordVideo begins at the first painted frame (which is why the .webm is
// shorter than the browser session), but scene 1 only animates once fonts and
// its screenshot are decoded. Muxing from video t=0 would therefore put the
// narration early by that blank stretch. This module decodes the first seconds
// of the webm to 1x1 frames (mean colour of the hero area) and finds the frame
// where the entrance starts; the result is the silence master-audio.mjs must
// prepend.
//
// Usage: node measure-preroll.mjs [--webm path] [--search 4] [--debug]

import { readFileSync, readdirSync, rmSync, mkdirSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

function findFfmpeg() {
  const base = path.join(process.env.LOCALAPPDATA || "", "ms-playwright");
  let dirs = [];
  try {
    dirs = readdirSync(base)
      .filter((d) => d.startsWith("ffmpeg-"))
      .sort()
      .reverse();
  } catch {
    throw new Error(`no ms-playwright directory at ${base}`);
  }
  for (const d of dirs) {
    const exe = path.join(base, d, "ffmpeg-win64.exe");
    try {
      execFileSync(exe, ["-hide_banner", "-version"], { stdio: "ignore" });
      return exe;
    } catch {}
  }
  throw new Error("Playwright ffmpeg not found (run npx playwright install ffmpeg)");
}

// 1x1 RGB PNG -> luma. The PNG holds a single scanline: [filter, R, G, B]
// compressed with zlib.
function pngLuma(file) {
  const buf = readFileSync(file);
  let off = 8;
  let w = 0;
  let h = 0;
  let depth = 0;
  let color = 0;
  const idat = [];
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString("ascii", off + 4, off + 8);
    const body = off + 8;
    if (type === "IHDR") {
      w = buf.readUInt32BE(body);
      h = buf.readUInt32BE(body + 4);
      depth = buf[body + 8];
      color = buf[body + 9];
    } else if (type === "IDAT") {
      idat.push(buf.subarray(body, body + len));
    } else if (type === "IEND") break;
    off = body + len + 4;
  }
  if (w !== 1 || h !== 1 || depth !== 8 || color !== 2) {
    throw new Error(`${file}: expected 1x1 rgb24 PNG, got ${w}x${h} depth ${depth} color ${color}`);
  }
  const raw = inflateSync(Buffer.concat(idat));
  if (raw.length < 4) throw new Error(`${file}: short scanline`);
  const [r, g, b] = [raw[1], raw[2], raw[3]];
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function measurePreroll(webm, { search = 4, debug = false } = {}) {
  const outDir = path.join(here, "..", "_tmp", "preroll");
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const ffmpeg = findFfmpeg();
  execFileSync(
    ffmpeg,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      webm,
      "-t",
      String(search),
      "-vf",
      // Mean colour of the hero headline area; the fade-in shifts it visibly.
      "crop=iw*0.6:ih*0.5:iw*0.05:ih*0.25,scale=1:1,format=rgb24",
      "-y",
      path.join(outDir, "f%04d.png"),
    ],
    { stdio: "inherit" },
  );

  const frames = readdirSync(outDir)
    .filter((f) => f.endsWith(".png"))
    .sort();
  const luma = frames.map((f) => pngLuma(path.join(outDir, f)));
  if (debug) console.log(luma.map((v, i) => `${i}:${v.toFixed(1)}`).join(" "));

  // Baseline = the blank pre-play state. The entrance starts when the region
  // first moves away from it by more than encoder noise.
  const baseline = [...luma.slice(0, 3)].sort((a, b) => a - b)[1];
  const onset = luma.findIndex((v) => Math.abs(v - baseline) > 0.8);
  if (frames.length < 10 || onset < 0) {
    throw new Error(`no entrance detected in the first ${search}s (baseline ${baseline.toFixed(1)})`);
  }
  // Frame 0 is video t=0, so the entrance begins onset/25 s into the video.
  return onset / 25;
}

const isMain =
  process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const args = process.argv.slice(2);
  const arg = (name, fallback) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : fallback;
  };
  const webm = path.resolve(arg("--webm", path.join(here, "raw", "explainer-silent.webm")));
  const seconds = measurePreroll(webm, {
    search: Number(arg("--search", 4)),
    debug: args.includes("--debug"),
  });
  console.log(`pre-roll: ${seconds.toFixed(3)}s`);
}
