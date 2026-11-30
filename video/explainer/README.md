# PolicyPulse explainer — build kit

A 5:00, 1280×720 product explainer rendered entirely from local assets. Playwright captures at 25 fps; the
MP4 is encoded on a 30 fps time grid (see limitations).

| File | What it is |
|---|---|
| `index.html` | Self-contained slideshow: 12 scenes, CSS tokens, Manrope, caption band, progress bar, deterministic 300 s timeline |
| `narrate.ps1` | Windows SAPI synth for one WAV (`System.Speech`, 22.05 kHz mono 16-bit) |
| `narrate.mjs` | Reads scenes from `index.html`, synthesises per-scene WAVs, builds the 300 s narration bed + manifest |
| `master-audio.mjs` | Compresses/limits the voice to broadcast loudness, adds the synthesised pad and scene whooshes |
| `record.mjs` | Playwright Chromium `recordVideo` at 1280×720; waits for `window.__done`, saves `raw/explainer-silent.webm`, writes `raw/timing.json` |
| `measure-preroll.mjs` | Finds where the entrance starts inside the webm (blank footage before the page clock) |
| `qa-scenes.mjs` | Seeks every scene, screenshots it to `qa/`, reports console errors and clipped text |
| `fonts/manrope-latin.woff2` | Manrope variable font (copied from `@fontsource-variable/manrope`) |
| `narration/` | `text/sNN.txt`, `wav/sNN.wav`, `narration.wav` (300.000 s), `narration-master.wav`, `manifest.json` |
| `raw/` | Silent screen recording |
| `qa/` | One still per scene, for design review |

The output lives one level up: `video/policypulse-explainer.mp4`.

## Build

Run from the repository root (`D:\Designathon_Compliance_Copilot`).

```bash
# 1. Narration (SAPI: "Microsoft Zira Desktop", rate +1). Add --force to re-synthesise.
node video/explainer/narrate.mjs --rate 1

# 2. Silent recording (~5 min; run in the background if you like).
node video/explainer/record.mjs

# 3. Master the voice (compression, limiter, pad, whooshes). record.mjs measured the
#    blank pre-roll into raw/timing.json; the pad lines the narration up with the picture.
node video/explainer/master-audio.mjs

# 4. Mux with VLC. Playwright's bundled ffmpeg can decode these files but has no AAC encoder,
#    so VLC does the H.264/AAC encode. VLC stops at the shorter input (the narration).
"/c/Program Files/VideoLAN/VLC/vlc.exe" -I dummy --no-video-title-show \
  video/explainer/raw/explainer-silent.webm \
  --input-slave=video/explainer/narration/narration-master.wav \
  --sout "#transcode{vcodec=h264,vb=2800,acodec=mp4a,ab=128,channels=1,samplerate=44100,fps=30}:std{access=file,mux=mp4,dst=video/policypulse-explainer.mp4}" \
  vlc://quit
```

`measure-preroll.mjs` decodes the first seconds of the webm to 1×1 frames with Playwright's bundled
ffmpeg and finds the frame where the hero entrance starts, so the silence matches what Chromium
actually captured rather than a guess. `record.mjs` runs it and writes `raw/timing.json`;
`master-audio.mjs` reads that automatically (`--lead` overrides it). Intermediate frames go to
`video/_tmp/` (ignored).

## How the timing works

Each `<section class="scene">` carries `data-duration` and `data-narration`; those two attributes are the
single source of truth for both the picture and the voice. `narrate.mjs` places each clip at
`scene start + 0.45 s` on a 300 s bed and fails loudly if a clip no longer fits its slot. If you edit the
narration, re-run steps 1–3 and update the footer timecodes (derived from the durations) plus
`docs/demo/EXPLAINER-5MIN.md`.

Current scene starts (seconds): `0, 20, 46, 76, 101, 122, 150, 177, 201, 225, 251, 270`.

## Motion layer

Every scene animates on activation, not on load: `[data-stagger]` groups give their children a 90 ms
cascade via the `--d` custom property, and each scene adds its own micro-motion (the findings queue
scan band, arrows hopping along the architecture rails, the process rail lighting up, the close-card
sheen, the topbar live dot). A full-screen light `sweep` plays on every scene cut, behind a slow
three-blob aurora drift. All of it is pure CSS and ties to `.scene.active`, so the deterministic
timeline and `window.__seek` stay in control.

`qa-scenes.mjs` and `__seek` add `body.no-anim`, which pins every animation to its final state (no
transitions, no sweep) so screenshots and captured stills are reproducible.

## Assets and honesty

- Real captures used: `../shots/landing.png`, `_finding-detail.png`, `_findings.png`, `_approved-bottom.png`.
- `audit.png`, `circulars.png`, `discovery.png`, `email-settings.png`, `findings-critical.png`, `signin.png`
  are byte-identical sign-in screenshots and are deliberately unused. Workflow screens without a capture
  (ingest pipeline, Q&A, watch, architecture, value, close) are typographic reconstructions labelled
  **WORKFLOW VIEW**; app captures are labelled **LIVE APP**.
- No external images, no web fonts at runtime, no invented metrics. The findings queue is the seeded demo
  workspace and says so.
- Narration is synthetic (Zira). It is clear and consistent but audibly a screen reader; swap in a human
  take for external publication.
- Playwright's `recordVideo` captures at 25 fps. The `fps=30` VLC step only places the timestamps on a 30 fps
  grid; it does not duplicate frames. A true 30 fps master needs a 30 fps capturer or a full ffmpeg
  (`ffmpeg -r 30`), neither of which is installed here.
