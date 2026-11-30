// Build the narration track for the PolicyPulse explainer.
//
// 1. Read scene durations + narration from index.html (single source of truth).
// 2. Synthesise one WAV per scene with Windows SAPI (narrate.ps1).
// 3. Place each clip at its scene start (small lead-in) on a 300 s mono bed.
// 4. Report overflows so scene timings can be rebalanced before recording.
//
// Usage: node narrate.mjs [--voice "Microsoft Zira Desktop"] [--rate 0]

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const htmlPath = path.join(here, "index.html");
const workDir = path.join(here, "narration");
const textDir = path.join(workDir, "text");
const wavDir = path.join(workDir, "wav");
for (const dir of [workDir, textDir, wavDir]) mkdirSync(dir, { recursive: true });

const args = process.argv.slice(2);
const argOf = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const VOICE = argOf("--voice", "Microsoft Zira Desktop");
const RATE = Number(argOf("--rate", "0"));
const FORCE = args.includes("--force");
const SAMPLE_RATE = 22050;
const LEAD_IN = 0.45; // seconds of silence after a scene cut before speech
const TAIL = 0.9; // minimum quiet at the end of a scene

// --- 1. parse scenes -------------------------------------------------------
const html = readFileSync(htmlPath, "utf8");
const sceneRe = /<section\s+class="scene"([\s\S]*?)>([\s\S]*?)<\/section>/g;
const decode = (s) =>
  s
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&mdash;/g, "\u2014")
    .replace(/&ndash;/g, "\u2013")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const scenes = [];
for (const match of html.matchAll(sceneRe)) {
  const attrs = match[1];
  const duration = Number(attrs.match(/data-duration="(\d+(?:\.\d+)?)"/)?.[1]);
  const narration = decode(attrs.match(/data-narration="([\s\S]*?)"/)?.[1] ?? "");
  const label = attrs.match(/data-label="([\s\S]*?)"/)?.[1] ?? "";
  if (!duration || !narration) {
    console.error(`Scene ${scenes.length + 1}: missing data-duration or data-narration`);
    process.exit(1);
  }
  scenes.push({ index: scenes.length + 1, duration, narration, label });
}

const total = scenes.reduce((sum, s) => sum + s.duration, 0);
let start = 0;
for (const s of scenes) {
  s.start = start;
  start += s.duration;
}

// --- 2. speech-friendly text ----------------------------------------------
function forSpeech(text) {
  let out = text;
  const replacements = [
    [/\bPolicyPulse\b/g, "Policy Pulse"],
    [/\bIRDAI\b/g, "I R D A I"],
    [/\bRBI\b/g, "R B I"],
    [/\bSEBI\b/g, "S E B I"],
    [/\bDPDP\b/g, "D P D P"],
    [/\bSSO\b/g, "S S O"],
    [/\bOCR\b/g, "O C R"],
    [/\bAPIs\b/g, "A P Is"],
    [/\bAPI\b/g, "A P I"],
    [/\bPDFs\b/g, "P D Fs"],
    [/\bPDF\b/g, "P D F"],
    [/\bURLs\b/g, "U R Ls"],
    [/\bURL\b/g, "U R L"],
    [/\bQ&A\b/g, "Q and A"],
    [/\bZod\b/g, "Zod"],
    [/ \u2014 /g, ", "],
    [/\u2014/g, ", "],
    [/\s+/g, " "],
  ];
  for (const [re, to] of replacements) out = out.replace(re, to);
  return out.trim();
}

// --- 3. WAV helpers -------------------------------------------------------
function readWav(buf) {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") {
    throw new Error("not a RIFF/WAVE file");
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
  if (!fmt || !data) throw new Error("missing fmt/data chunk");
  return {
    fmt,
    data,
    bytes: data.size,
    seconds: data.size / (fmt.sampleRate * fmt.channels * (fmt.bitsPerSample / 8)),
  };
}

function speechWav(samples, seconds) {
  const dataBytes = samples.length * 2;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write("RIFF", 0, "ascii");
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write("WAVE", 8, "ascii");
  buf.write("fmt ", 12, "ascii");
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // mono
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36, "ascii");
  buf.writeUInt32LE(dataBytes, 40);
  for (let i = 0; i < samples.length; i++) buf.writeInt16LE(samples[i], 44 + i * 2);
  return buf;
}

// --- 4. synthesise ---------------------------------------------------------
const results = [];
for (const scene of scenes) {
  const stem = `s${String(scene.index).padStart(2, "0")}`;
  const txtPath = path.join(textDir, `${stem}.txt`);
  const wavPath = path.join(wavDir, `${stem}.wav`);
  const spoken = forSpeech(scene.narration);
  writeFileSync(txtPath, spoken, "utf8");

  if (FORCE || !existsSync(wavPath)) {
    execFileSync(
      "powershell",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        path.join(here, "narrate.ps1"),
        "-TextFile",
        txtPath,
        "-Out",
        wavPath,
        "-Voice",
        VOICE,
        "-Rate",
        String(RATE),
      ],
      { stdio: ["ignore", "pipe", "inherit"] },
    );
  }

  const wav = readWav(readFileSync(wavPath));
  if (
    wav.fmt.sampleRate !== SAMPLE_RATE ||
    wav.fmt.channels !== 1 ||
    wav.fmt.bitsPerSample !== 16
  ) {
    throw new Error(
      `${stem}.wav is ${wav.fmt.sampleRate}Hz/${wav.fmt.channels}ch/${wav.fmt.bitsPerSample}bit; expected 22050/1/16`,
    );
  }
  const words = spoken.split(/\s+/).length;
  const room = scene.duration - LEAD_IN - TAIL;
  results.push({
    ...scene,
    stem,
    words,
    speech: Number(wav.seconds.toFixed(2)),
    room: Number(room.toFixed(2)),
    overflow: wav.seconds > room,
  });
}

// --- 5. build the 300 s bed ------------------------------------------------
const totalSamples = Math.round(total * SAMPLE_RATE);
const bed = new Int16Array(totalSamples);
for (const r of results) {
  const wav = readWav(readFileSync(path.join(wavDir, `${r.stem}.wav`)));
  const src = readFileSync(path.join(wavDir, `${r.stem}.wav`)).subarray(
    wav.data.offset,
    wav.data.offset + wav.bytes,
  );
  const srcSamples = new Int16Array(src.buffer, src.byteOffset, Math.floor(src.length / 2));
  const at = Math.round((r.start + LEAD_IN) * SAMPLE_RATE);
  const end = Math.min(totalSamples, at + srcSamples.length);
  for (let i = at; i < end; i++) bed[i] = srcSamples[i - at];
}

const bedPath = path.join(workDir, "narration.wav");
writeFileSync(bedPath, speechWav(bed, total));

const manifest = {
  voice: VOICE,
  rate: RATE,
  sampleRate: SAMPLE_RATE,
  totalSeconds: total,
  leadIn: LEAD_IN,
  scenes: results.map((r) => ({
    scene: r.index,
    label: r.label,
    start: r.start,
    duration: r.duration,
    words: r.words,
    speechSeconds: r.speech,
    roomSeconds: r.room,
    overflow: r.overflow,
  })),
};
writeFileSync(path.join(workDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

console.log(`voice: ${VOICE} (rate ${RATE})   total: ${total}s   clips: ${results.length}`);
for (const r of results) {
  const wpm = Math.round((r.words / r.speech) * 60);
  console.log(
    `  ${String(r.index).padStart(2, "0")} ${String(r.duration).padStart(2)}s @ ${String(r.start).padStart(3)}s  ` +
      `speech ${r.speech.toFixed(2).padStart(6)}s  room ${r.room.toFixed(1).padStart(5)}s  ${wpm} wpm  ${r.overflow ? "OVERFLOW" : "ok"}`,
  );
}
const overflow = results.filter((r) => r.overflow);
console.log(
  overflow.length
    ? `\n${overflow.length} scene(s) overflow; rebalance durations.`
    : "\nall scenes fit.",
);
console.log(`bed: ${bedPath}`);
