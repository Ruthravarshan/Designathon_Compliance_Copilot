// Master the explainer narration for the final cut.
//
// narration.wav is the raw concatenation of the SAPI clips: clear, but quiet
// (-21 dBFS RMS) and with no production bed. This script:
//   1. compresses the voice and lifts it to roughly -16 dBFS RMS, peak <= -1 dBFS;
//   2. lays a very low sine pad under it (synthesised, no licensed music);
//   3. adds a quiet band-passed whoosh on each scene cut, matching the visual sweep.
//
// Output: narration/narration-master.wav (22050 Hz mono 16-bit).
// The mux step uses this file instead of narration.wav.
//
// The recording opens on a blank hero while fonts and the first screenshot
// decode, so muxing from video t=0 would put the voice early. record.mjs
// writes that pre-roll to raw/timing.json, which is used here automatically.
//
// Usage: node master-audio.mjs [--lead 0.62]   (seconds, 0-10; overrides timing.json)

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const inPath = path.join(here, "narration", "narration.wav");
const manifestPath = path.join(here, "narration", "manifest.json");
const outPath = path.join(here, "narration", "narration-master.wav");

const SR = 22050;

const args = process.argv.slice(2);
const leadArg = args.indexOf("--lead");
let lead = 0;
if (leadArg >= 0) {
  lead = Number(args[leadArg + 1]) || 0;
} else {
  try {
    const timing = JSON.parse(readFileSync(path.join(here, "raw", "timing.json"), "utf8"));
    lead = Number(timing.preRollSeconds) || 0;
  } catch {}
}
lead = Math.max(0, Math.min(10, lead));
const leadSamples = Math.round(lead * SR);

function readWav(file) {
  const buf = readFileSync(file);
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error(`${file}: not a RIFF/WAVE file`);
  }
  let offset = 12;
  let fmt = null;
  let data = null;
  while (offset + 8 <= buf.length) {
    const id = buf.toString("ascii", offset, offset + 4);
    const size = buf.readUInt32LE(offset + 4);
    const body = offset + 8;
    if (id === "fmt ") {
      fmt = {
        audioFormat: buf.readUInt16LE(body),
        channels: buf.readUInt16LE(body + 2),
        sampleRate: buf.readUInt32LE(body + 4),
        bitsPerSample: buf.readUInt16LE(body + 14),
      };
    } else if (id === "data") {
      data = { offset: body, size: Math.min(size, buf.length - body) };
    }
    offset = body + size + (size % 2);
  }
  if (!fmt || !data) throw new Error(`${file}: missing fmt/data chunk`);
  if (
    fmt.audioFormat !== 1 ||
    fmt.channels !== 1 ||
    fmt.sampleRate !== SR ||
    fmt.bitsPerSample !== 16
  ) {
    throw new Error(
      `${file}: expected PCM 22050 Hz mono 16-bit, got ${fmt.sampleRate} Hz/${fmt.channels} ch/${fmt.bitsPerSample} bit`,
    );
  }
  const samples = new Float32Array(data.size / 2);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = buf.readInt16LE(data.offset + i * 2) / 32768;
  }
  return samples;
}

function writeWav(file, samples) {
  const dataBytes = samples.length * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  writeFileSync(file, buf);
}

function stats(samples) {
  let peak = 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = Math.abs(samples[i]);
    if (a > peak) peak = a;
    sum += samples[i] * samples[i];
  }
  const rms = Math.sqrt(sum / samples.length);
  const db = (v) => (v > 0 ? (20 * Math.log10(v)).toFixed(1) : "-inf");
  return { peak, rms, peakDb: db(peak), rmsDb: db(rms) };
}

const voice = readWav(inPath);
const seconds = voice.length / SR;
const before = stats(voice);

// --- 1. compressor ----------------------------------------------------------
// Tame the body of the voice; the limiter below handles the peaks.
const THRESHOLD = Math.pow(10, -26 / 20);
const RATIO = 2.5;
const attack = Math.exp(-1 / (0.005 * SR));
const release = Math.exp(-1 / (0.14 * SR));
const compressed = new Float32Array(voice.length);
let env = 0;
for (let i = 0; i < voice.length; i++) {
  const a = Math.abs(voice[i]);
  env = a > env ? attack * env + (1 - attack) * a : release * env + (1 - release) * a;
  let gain = 1;
  if (env > THRESHOLD) gain = Math.pow(env / THRESHOLD, 1 / RATIO - 1);
  compressed[i] = voice[i] * gain;
}

// --- 2. lookahead limiter + loudness lift ----------------------------------
// A sliding maximum over a 4 ms lookahead decides the gain before a peak
// arrives, so the ceiling is never crossed and the lift is not peak-bound.
function limit(input, ceiling) {
  const look = Math.round(0.004 * SR);
  const n = input.length;
  const need = new Float32Array(n);
  let maxCut = 1;
  for (let i = 0; i < n; i++) {
    let m = 0;
    const end = Math.min(n, i + look);
    for (let j = i; j < end; j++) {
      const a = Math.abs(input[j]);
      if (a > m) m = a;
    }
    need[i] = m > ceiling ? ceiling / m : 1;
    if (need[i] < maxCut) maxCut = need[i];
  }
  const out = new Float32Array(n);
  let g = 1;
  const rel = 1 - Math.exp(-1 / (0.06 * SR));
  for (let i = 0; i < n; i++) {
    g = need[i] < g ? need[i] : g + rel * (need[i] - g);
    out[i] = input[i] * Math.min(g, need[i]);
  }
  return { out, maxCut };
}

const TARGET_RMS = 0.135; // about -17.4 dBFS: clear and forward, still natural
const CEILING = 0.89; // -1.0 dBFS
let limited = compressed;
let limiterCut = 1;
let makeup = 1;
for (let pass = 0; pass < 2; pass++) {
  const rms = stats(limited).rms;
  makeup *= TARGET_RMS / rms;
  const boosted = new Float32Array(compressed.length);
  for (let i = 0; i < boosted.length; i++) boosted[i] = compressed[i] * makeup;
  const res = limit(boosted, CEILING);
  limited = res.out;
  limiterCut = res.maxCut;
}

// --- 3. synth pad -----------------------------------------------------------
// Ten 30 s blocks with 3 s crossfades. Low register, sine partials, slow
// tremolo: present in the mix, never competing with the voice.
const CHORDS = [
  [130.81, 196.0, 261.63, 329.63], // C
  [110.0, 164.81, 261.63, 329.63], // Am7
  [87.31, 174.61, 261.63, 349.23], // Fmaj7
  [98.0, 196.0, 246.94, 392.0], // G
  [130.81, 196.0, 261.63, 392.0], // C(add9)
  [110.0, 164.81, 261.63, 329.63],
  [87.31, 174.61, 261.63, 349.23],
  [98.0, 196.0, 246.94, 392.0],
  [130.81, 196.0, 261.63, 329.63],
  [130.81, 196.0, 261.63, 329.63],
];
const BLOCK = 30;
const FADE = 3;
const PARTIAL_AMP = 0.0032;
const DETUNE = 0.07;

const pad = new Float32Array(voice.length);
for (let i = 0; i < pad.length; i++) {
  const t = i / SR;
  const idx = Math.min(CHORDS.length - 1, Math.floor(t / BLOCK));
  const local = t - idx * BLOCK;
  const next = Math.min(CHORDS.length - 1, idx + 1);
  let w = 0;
  if (local > BLOCK - FADE && idx < CHORDS.length - 1) {
    const u = (local - (BLOCK - FADE)) / FADE;
    w = u * u * (3 - 2 * u);
  }
  const trem = 1 + 0.12 * Math.sin(2 * Math.PI * 0.05 * t + idx * 1.7);
  let sample = 0;
  for (let p = 0; p < 4; p++) {
    const a = CHORDS[idx][p];
    const b = CHORDS[next][p];
    const f = a * (1 - w) + b * w;
    const ph1 = 2 * Math.PI * (f + DETUNE) * t;
    const ph2 = 2 * Math.PI * (f - DETUNE) * t;
    sample += Math.sin(ph1) + Math.sin(ph2);
  }
  pad[i] = sample * PARTIAL_AMP * trem;
}

// Overall fade so the bed does not start or stop abruptly.
const fadeIn = 3 * SR;
const fadeOut = 3 * SR;
for (let i = 0; i < Math.min(fadeIn, pad.length); i++) pad[i] *= i / fadeIn;
for (let i = 0; i < Math.min(fadeOut, pad.length); i++) {
  pad[pad.length - 1 - i] *= i / fadeOut;
}

// --- 4. whooshes on scene cuts ---------------------------------------------
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const rand = mulberry32(7);
const whooshLen = Math.round(0.8 * SR);
const w0 = (2 * Math.PI * 900) / SR;
const alpha = Math.sin(w0) / (2 * 0.7);
const b0 = alpha;
const b2 = -alpha;
const a0 = 1 + alpha;
const a1 = -2 * Math.cos(w0);
const a2 = 1 - alpha;

for (const scene of manifest.scenes) {
  if (scene.start === 0) continue;
  const at = Math.round((scene.start - 0.28) * SR);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  for (let i = 0; i < whooshLen; i++) {
    const idx = at + i;
    if (idx < 0 || idx >= pad.length) continue;
    const x = rand() * 2 - 1;
    const y = (b0 * x + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    const u = i / whooshLen;
    const env = Math.sin(Math.PI * u) ** 2;
    pad[idx] += y * env * 0.04;
  }
}

// --- 5. mix and write -------------------------------------------------------
// The silence keeps audio t=0 aligned with the recorded video t=0.
const out = new Float32Array(voice.length + leadSamples);
for (let i = 0; i < voice.length; i++) {
  out[leadSamples + i] = Math.max(-0.97, Math.min(0.97, limited[i] + pad[i]));
}
writeWav(outPath, out);

const after = stats(out);
const fmt = (s) => `peak ${s.peakDb} dBFS · RMS ${s.rmsDb} dBFS`;
console.log(`input   ${seconds.toFixed(3)} s · ${fmt(before)}`);
if (lead > 0) console.log(`lead    ${lead.toFixed(3)} s of silence (recording pre-roll)`);
console.log(
  `speech  compressor 2.5:1 @ -26 dBFS · makeup x${makeup.toFixed(2)} · limiter max cut ${limiterCut.toFixed(2)} · ${fmt(stats(limited))}`,
);
console.log(`bed     pad + ${manifest.scenes.length - 1} whooshes · ${fmt(stats(pad))}`);
console.log(`output  ${fmt(after)}`);
console.log(`wrote ${outPath}`);
