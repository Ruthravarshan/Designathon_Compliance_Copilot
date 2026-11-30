# PolicyPulse — 5:00 explainer (shot-by-shot)

| | |
|---|---|
| **Runtime** | 5:00 (300 s), 12 scenes, 1280×720, 16:9; captured at 25 fps, encoded on a 30 fps time grid |
| **Narration** | 698 words, Microsoft Zira Desktop (Windows SAPI, rate +1), synthetic voice |
| **Deliverable** | `video/policypulse-explainer.mp4` (H.264 + AAC) |
| **Source** | `video/explainer/index.html` (self-contained HTML/CSS/JS timeline) |
| **Recording** | `video/explainer/record.mjs` → `video/explainer/raw/explainer-silent.webm` |
| **Audio** | `video/explainer/narrate.mjs` → `narration.wav`, then `master-audio.mjs` → `narration-master.wav` (compressed voice, synth pad, scene whooshes) |
| **Mux** | VLC 3.0.24 (`libx264` + `mp4a`, 30 fps) — see [Production](#production) |

**Honesty rule.** Every claim on screen and in the voice track is either shipped in this build or explicitly
labelled *designed next*. There are no invented metrics, benchmarks, customer names, or ROI figures. The
findings queue is the seeded demo workspace and is badged as such in scene 05. Panels that stand in for
workflow screens without a matching capture are labelled **WORKFLOW VIEW**; panels taken from the running
app are labelled **LIVE APP**.

---

## Scene map

| # | Time | Dur | Beat | Visual source | Label |
|---|---|---|---|---|---|
| 01 | 0:00–0:20 | 20 s | Hook | `video/shots/landing.png` (crop) | THE HOOK |
| 02 | 0:20–0:46 | 26 s | Problem | Designed paper chain (real IRDAI quote) | THE PROBLEM |
| 03 | 0:46–1:16 | 30 s | Ingest | Designed 5-step pipeline + source strip | INGEST |
| 04 | 1:16–1:41 | 25 s | Verify | `video/shots/_finding-detail.png` (crop) + formula | VERIFY |
| 05 | 1:41–2:02 | 21 s | Findings | `video/shots/_findings.png` (crop) | FINDINGS |
| 06 | 2:02–2:30 | 28 s | Proof + redline | `_finding-detail.png` crop + live HTML redline | PROOF & REDLINE |
| 07 | 2:30–2:57 | 27 s | Review + audit | `video/shots/_approved-bottom.png` (crop) | REVIEW & AUDIT |
| 08 | 2:57–3:21 | 24 s | Grounded Q&A | Designed Q&A panel + refusal card | GROUNDED Q&A |
| 09 | 3:21–3:45 | 24 s | Watch + notifications | Designed watch table + outbox | WATCH & OUTBOX |
| 10 | 3:45–4:11 | 26 s | Architecture + security | Designed architecture diagram | ARCHITECTURE |
| 11 | 4:11–4:30 | 19 s | Business value | Designed value cards + honesty chips | VALUE |
| 12 | 4:30–5:00 | 30 s | Roadmap + close | Designed close card | SHIPPED & NEXT |

All cuts are a **700 ms cross-fade with a 14 px rise** (the outgoing scene stays underneath). Screenshots
carry a slow Ken Burns push (scale 1.00 → 1.06, 24–30 s, `ease-out`) so no frame is static. The caption
band at the bottom changes per scene; the blue progress bar and the `NN / 12` counter run continuously.

---

## 01 · The hook — 0:00–0:20 (20 s)

**Visual.** Hero title "Regulatory change, with receipts." beside a cropped landing-page card: an IRDAI
cyber-security clause, `POL-SEC-02`, an 88% verification badge, and "Human sign-off required". Issuer chips
IRDAI · RBI · SEBI · DPDP. Slow push-in on the card.

**On-screen text.** `THE HOOK` · **Regulatory change, with receipts.** · "A cited gap, an editable redline,
and a recorded human decision — in one workspace." · `5:00 · 12 SCENES · PRODUCT WALKTHROUGH`

**Narration.**
> Regulators publish faster than compliance teams can read. One circular can touch dozens of policies, and
> the decision that follows often lives in an email. PolicyPulse is the workspace that keeps the proof: the
> clause, the change, and the person who signed it off. Regulatory change, with receipts.

**Transition.** Fade to scene 02.

---

## 02 · The problem — 0:20–0:46 (26 s)

**Visual.** A paper panel quoting the real IRDAI/IT/CYBER/2023 §4.2 six-hour incident-reporting clause, with
regulator, section, and page. Below it, today's chain: `highlight → guess → email → memory`, ending in
**NO RECORD**. Left column: the headline and three failures — *No clause*, *No reason*, *No record*. Paper
chips: *No clause link · No policy mapping · No review record*.

**On-screen text.** `THE PROBLEM` · **A decision you cannot defend is the expensive failure.** ·
"Critical and cyber security incidents shall be reported to the IRDAI within six hours of detection…" ·
`TODAY: HIGHLIGHT → GUESS → EMAIL → MEMORY` · `NO RECORD`

**Narration.**
> Here is the expensive failure. A long IRDAI or RBI circular lands as a PDF. An analyst highlights every
> sentence that says shall, guesses which policy it touches, and chases the owner. Months later, an auditor
> asks why a control changed. If the answer is a memory or a forwarded email, the decision cannot be
> defended. The problem is not effort. It is evidence.

**Transition.** Fade to scene 03. *(This is the only scene built entirely from typography — the point is
that the evidence is missing, so there is no product screenshot to show.)*

---

## 03 · Ingest — 0:46–1:16 (30 s)

**Visual.** Five numbered pipeline cards — Source, Guard, Dedupe, Store, Extract — each with a guard label
(`owner / admin only`, `fails closed`, `tenant-safe`, `no fake success`, `quote verified`). A source strip
for the IRDAI 2023 cyber guidelines: *source URL kept · checksum stored · page 12 cited*. A run trace:
`fetch → store → extract → verify → publish`.

**On-screen text.** `01 · INGEST` · **Start with the source. Keep the original.** · `SHIPPED IN THIS BUILD` ·
"Unreachable or unconfigured sources fail visibly. No document is invented."

**Narration.**
> PolicyPulse starts with a real source. An owner adds a tracked regulator source, uploads a PDF, or pastes
> a link. The fetch is allowlist-bound and guarded against server-side request forgery. Checksums deduplicate
> it. The original PDF and its source URL are stored. Extraction then reads the document page by page, clause
> by clause. If a source is not configured, the app says so. It never invents a document.

**Transition.** Fade to scene 04; the shot starts its slow pan as soon as the scene is active.

---

## 04 · Verify — 1:16–1:41 (25 s)

**Visual.** Left rail: **Every quote is checked before it counts.** and the published confidence formula as
three weighted bars — 40% citation verified, 35% policy mapping, 25% rule certainty — totalling 96%. Right:
a cropped live-app source clause (`IRDAI · SECTION 4.2 · PAGE 12`, tagged **LIVE APP**) with a footnote: an
inexact quote is flagged for review, never cited.

**On-screen text.** `02 · VERIFY` · `SOURCE CLAUSE · IRDAI · SECTION 4.2 · PAGE 12` · `96% OVERALL` ·
`EXACT SUBSTRING · MIN 12 CHARS` · "Weighted formula · not a model score"

**Narration.**
> Every obligation keeps its evidence. The quoted sentence must be an exact substring of the stored clause,
> at least twelve characters, or it is flagged for review instead of shown as proof. Mapping to an internal
> policy is scored, and the confidence you see is a published formula: forty percent citation, thirty-five
> percent mapping, twenty-five percent rule certainty. Not a model's opinion.

**Transition.** Fade to scene 05.

---

## 05 · Findings — 1:41–2:02 (21 s)

**Visual.** Cropped live findings queue (**LIVE APP**) ordered by severity, then deadline, with mapped policy
and review state. Left rail: filters *Critical / Pending review / All* and the demo-disclosure line.

**On-screen text.** `03 · ASSESS` · **Gaps become a review queue.** ·
"Demo workspace: seeded and badged, not a benchmark. Order and severity come from rules." ·
`EVERY ROW CITES A CLAUSE`

**Narration.**
> Gaps become findings. Each row carries severity, the mapped policy, a deadline, and a review state.
> Critical first, then deadline. This is the demo workspace, seeded and badged, not a benchmark. What
> matters is that order and severity come from rules, not from a model's mood.

**Transition.** Fade to scene 06.

---

## 06 · Proof and redline — 2:02–2:30 (28 s)

**Visual.** Left: three proof items — *Source clause*, *Internal mapping*, *Draft redline* — and a red chip
**Drafted redline · not published**. Right, stacked: the live source clause crop (page 12), then a
word-level redline rendered in the page itself (struck text in red, additions in blue) for `POL-SEC-02 §4.2`,
changing "Cyber… escalated to the CISO" to "Critical and cyber security incidents… reported to IRDAI and
CERT-In within 6 hours". Footer of that card: *Policy register not edited* · *Approval queues the owner task*.

**On-screen text.** `04 · EXPLAIN` · **One page holds the whole argument.** · `DRAFT · NOT PUBLISHED` ·
`NOT PUBLISHED` (shot label)

**Narration.**
> Open one finding and the whole argument is on one page. The source clause, its regulator, section, page,
> and the internal policy it maps to. Below it, a word-level draft redline: what would be removed, what would
> be added. Read the label: drafted redline, not published. PolicyPulse never edits your policy register, and
> an unverified quote never reaches this page. Confidence is broken down, not asserted.

**Transition.** Fade to scene 07. *(The redline is rendered as HTML rather than cropped from a screenshot so
the removed/added words stay legible at 720p.)*

---

## 07 · Review and audit — 2:30–2:57 (27 s)

**Visual.** Three decision rows — *Approve draft* (selected), *Approve with edits*, *Reject* ("A written
reason is required"). A transaction strip: `status + review event + audit row → one transaction`, followed
by the audit event shape `finding.reviewed · actor · entity · timestamp · requestId` marked **APPEND-ONLY**.
Right: a cropped live decision card (**LIVE APP**) showing `APPROVED · Rajeshwari · 28 Nov 2026, 00:18 UTC`
and the review history, held static so the timestamp is readable.

**On-screen text.** `05 · DECIDE` · **A person decides. The system records it.** ·
`OUTBOX QUEUES THE EMAIL · WORKER RETRIES` · `DECISION ON RECORD · REVIEW HISTORY`

**Narration.**
> An authorized officer decides: approve the draft, approve with edits, or reject. A rejection needs a
> written reason. The decision, the review event, and the audit row commit together. The email is queued
> through the outbox, not sent inside the request; if sending fails, the decision still stands and the
> message waits. The record is append-only. There is no edit or delete for a decision once it is made.

**Transition.** Fade to scene 08.

---

## 08 · Grounded Q&A — 2:57–3:21 (24 s)

**Visual.** A Q&A panel headed **WORKSPACE-SCOPED**. Question: *Can we store payment data in Singapore?*
Answer: **No.** — payment system data only on servers in India, with a citation chip:
`RBI · Guidelines on Information Security and Data Localisation · §4.1 · p.21 · VERIFIED QUOTE`. Below, a
refusal card: *No evidence* → "I can't ground that in the stored policies. Escalate to the compliance owner."
Panel footer: *Grounded · Extractive fallback · Refuses without evidence*.

**On-screen text.** `06 · ASK` · **Answers with a page number.** ·
`CITATIONS OR REFUSAL` · `GEMINI OPTIONAL · FALLBACK LABELLED` · `NO OPEN-WEB SOURCE`

**Narration.**
> Policy Q&A answers from stored clauses and policies, not from the open internet. Ask whether payment data
> can sit in Singapore, and the answer quotes the RBI clause and links the page it came from. When the
> evidence is missing, the assistant refuses instead of guessing. If Gemini is unavailable, retrieval still
> answers with quoted clauses, and the interface says which path ran.

**Transition.** Fade to scene 09. *(The panel is labelled **WORKFLOW VIEW** and "illustrative Q&A over the
seeded demo corpus" — the wording and citation are from the demo corpus, not a live regulator lookup.)*

---

## 09 · Watch and notifications — 3:21–3:45 (24 s)

**Visual.** A watch table — RBI (weekly + on demand, checksum diff, Tracked), SEBI CSCRF 2024 (run history
kept, Tracked), IRDAI (manual, **Paused**) — with the five-stage run trace. An outbox strip with three
queued mail types: `circular.received`, `finding.reviewed`, `assignment.created`, tagged *outbox · queued ·
retried*. Chips: *Posture alerts · Run history kept · Safe failure codes*.

**On-screen text.** `07 · WATCH` · **Watch the source, not the inbox.** ·
`WORKFLOW VIEW · DEMO` · `SSRF-GUARDED FETCH` · `CHECKSUM REVISIONING` · `EMAIL PREFERENCES + SUPPRESSION`

**Narration.**
> Watch runs check the regulator sources you track. New documents are checksummed against what you already
> hold, so the same circular is never ingested twice. Owners see run history and posture alerts. Email
> follows the work: circular received, decision recorded, assignment created. Everything lands in the
> outbox, with preferences and suppression respected.

**Transition.** Fade to scene 10.

---

## 10 · Architecture and security — 3:45–4:11 (26 s)

**Visual.** Four architecture nodes — Browser → same-origin API (Zod · RBAC · scope) → Prisma/Postgres
(tenant-scoped rows) → outbox/cron. Three boundary cards: **File proxy**, **Worker**, **AI boundary**. A
failure row: *Cross-tenant ID → 404* · *Email provider down → decision stands* · *Model unavailable →
labelled extractive fallback*. Footer chips: audit on access, rate limits, redacted logs, dark/responsive/
keyboard.

**On-screen text.** `08 · ARCHITECTURE` · **The boundary is enforced on the server.** · `SHIPPED ARCHITECTURE` ·
`SAME-ORIGIN, ROLE-CHECKED, WORKSPACE-SCOPED`

**Narration.**
> Under the interface, the browser talks to same-origin APIs. Every route validates input with Zod, checks
> the role on the server, and scopes the query to one workspace. Cross-tenant identifiers return not found.
> File access goes through an authorized proxy, so storage credentials never reach the browser. Logs are
> structured and redacted, and the Gemini key stays server-side.

**Transition.** Fade to scene 11. *(Also rendered as text/diagram, not a screenshot: no architecture
screenshot exists in `video/shots/`, and inventing one would be dishonest.)*

---

## 11 · Business value — 4:11–4:30 (19 s)

**Visual.** A statement — "The value is not a score. It is a **defensible file**." — beside four cards:
*Speed — Faster first pass*, *Consistency — Rules set severity*, *Defensibility — Evidence travels*,
*Readiness — Audit-ready by default*. Honesty chips underneath: *No invented ROI · No fabricated benchmarks ·
No autonomous publishing · Human sign-off on every decision*.

**On-screen text.** `09 · VALUE` · **A defensible decision, not a faster guess.**

**Narration.**
> The value is not magic. The first pass is faster because the reading and matching are done. Severity is
> consistent because a rule sets it. Decisions are defensible because the quote, the reason, and the reviewer
> travel with them. Audit preparation is already finished when the auditor arrives.

**Transition.** Fade to scene 12. *(Deliberately no percentage time-savings claim: none has been measured.)*

---

## 12 · Roadmap and close — 4:30–5:00 (30 s)

**Visual.** A brand-blue card. Two columns — **Shipped in this build**: URL/PDF ingestion, verified quotes,
findings + redlines, review + audit, grounded Q&A, watch runs, email outbox, four server-side roles.
**Designed next**: production SSO wiring, owner-editable matrix, assignment reminders, OCR for scanned PDFs,
Jira/ServiceNow, notification centre. The process spine `Ingest → Verify → Map → Gap → Redline → Review →
Audit`, then the proof line "No finding, redline, or policy change publishes itself." Title: **Regulatory
change, with receipts.** · `PolicyPulse · by Hexaware · 5:00`.

**On-screen text.** `SHIPPED TODAY · DESIGNED NEXT` · `NO INVENTED ROADMAP. NO INVENTED METRICS.`

**Narration.**
> Today, ingestion, verification, findings, redlines, review, audit, grounded Q&A, watch, and the email
> outbox are shipped. Production SSO, an owner-editable permission matrix, assignment reminders, OCR for
> scanned PDFs, and ticket integrations are designed next, not claimed now. PolicyPulse turns a regulator
> PDF into a cited gap and a recorded decision. Regulatory change, with receipts.

**Transition.** End card holds ~2.5 s after the last word; video ends at 5:00.

---

## Shipped vs designed (the claims this script makes)

**Shipped in this build**
- URL and PDF ingestion with an allowlist, SSRF guard, checksum dedupe, and the original stored.
- Page- and clause-marked extraction; exact-substring quote verification (minimum 12 characters).
- Scoring with the published 40 / 35 / 25 confidence formula.
- Findings queue ordered by severity then deadline, with mapped policies and review states.
- Word-level draft redlines; the policy register is never edited by the app.
- Approve / approve with edits / reject with a required reason; decision + review event + audit row in one
  transaction; append-only audit history.
- Grounded Q&A over stored clauses with citations; refusal when evidence is missing; labelled extractive
  fallback when Gemini is unavailable.
- Watch runs with checksum comparison and run history; transactional email outbox with preferences and
  suppression.
- Four server-side roles (OWNER / ADMIN / MEMBER / VIEWER), workspace-scoped queries, authorized file proxy.

**Designed next (not claimed as shipped)**
- Production SSO wiring (roles exist and are enforced; the SSO integration is not wired).
- Owner-editable permission matrix with per-user overrides.
- Assignment reminders and per-user notification centre.
- OCR for scanned PDFs.
- Jira / ServiceNow ticket creation.
- Admin console.

**Not claimed at all.** Any time saving, cost saving, accuracy percentage, customer count, or benchmark.

---

## Production

Everything is local; nothing is fetched at render time. Requirements used: Node 24, Playwright Chromium,
Windows SAPI (Zira), VLC 3.x, and the captures in `video/shots/`.

```bash
# 1. Narration: one WAV per scene with SAPI, then a 300.000 s bed aligned to scene starts.
#    Existing clips are reused; add --force to re-synthesise; --rate tunes pace.
node video/explainer/narrate.mjs --rate 1
#    → narration/wav/sNN.wav, narration/narration.wav, narration/manifest.json

# 2. Silent screen recording (Playwright writes WebM; the page ends itself at window.__done).
node video/explainer/record.mjs
#    → raw/explainer-silent.webm  (~305 s including the 1.5 s hold on the end card), raw/timing.json

# 3. Master the voice. record.mjs measured the blank pre-roll into raw/timing.json, and
#    master-audio.mjs pads the start by it so the narration lands on the page clock.
node video/explainer/master-audio.mjs
#    → narration/narration-master.wav (300 s + pre-roll)

# 4. Mux video + mastered narration to H.264/AAC MP4 with VLC.
#    Playwright's bundled ffmpeg is decode-only for this purpose (VP8/VP9/WebM, no AAC), so VLC is used.
"/c/Program Files/VideoLAN/VLC/vlc.exe" -I dummy --no-video-title-show \
  video/explainer/raw/explainer-silent.webm \
  --input-slave=video/explainer/narration/narration-master.wav \
  --sout "#transcode{vcodec=h264,vb=2800,acodec=mp4a,ab=128,channels=1,samplerate=44100,fps=30}:std{access=file,mux=mp4,dst=video/policypulse-explainer.mp4}" \
  vlc://quit
```

VLC stops at the shorter input, so the mastered narration trims the recording; the picture fades to the end
card while the last line lands. `master-audio.mjs` compresses and limits the voice to about -17 dBFS RMS
at a -1 dBFS ceiling and lays an original synthesised pad plus a quiet whoosh on each scene cut (no
licensed music). Verify with any player, or read the MP4 `mvhd` duration.

**Frame rate.** Playwright's video recorder captures at 25 fps; the `fps=30` transcode step puts the MP4 on a
1/30 s time grid without resampling (VLC does not up-sample). For a slow-pan slideshow the difference is not
visible, but the encode is 25 unique frames per second, not 30. A true 30 fps build needs a 30 fps capturer
(or `ffmpeg -r 30` after the fact), which this machine does not have.

**QA.** `node video/explainer/qa-scenes.mjs` seeks each scene, screenshots it to
`video/explainer/qa/scene-NN.png`, and reports console errors and clipped text.

---

## Asset notes and limitations

- **Duplicate captures.** `audit.png`, `circulars.png`, `discovery.png`, `email-settings.png`,
  `findings-critical.png`, and `signin.png` are byte-identical sign-in screenshots (same MD5). They are not
  used. The only real app captures in the film are `landing.png`, `_finding-detail.png`, `_findings.png`,
  and `_approved-bottom.png`; every other panel is a designed reconstruction labelled **WORKFLOW VIEW**.
- **Synthetic voice.** Microsoft Zira Desktop at rate +1 (~150–180 wpm). Intelligible and consistent, but
  clearly a screen reader, not a human narrator. Re-record with a human for external use.
- **Timing.** Narration is generated per scene and re-timed by re-running `narrate.mjs`; scene durations live
  in `data-duration` on each `<section>` in `index.html`, so the HTML is the single source of truth. The
  footer timecodes are derived from those values.
- **Demo data.** The approved finding, reviewer name, and timestamps come from the seeded demo workspace.
  The Q&A example uses the seeded corpus and says so on screen.
- **Not covered.** No live Gemini call is shown; the film describes the fallback, not a recorded model
  response. No mobile layout, admin console, or SSO flow is shown because they are not part of this build.
