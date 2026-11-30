# Submission checklist

Submit with buffer. Portals fail, uploads stall, and links break.

Scope for this pass: evaluation and delivery gates (build, tests, security, accessibility,
operations, demo assets). Marketplace/public-launch items that need an owner account (public repo
link, deployed URL, portal uploads) are left unchecked with the owner action named — they are not
claimed here.

## T-60: freeze

- [x] Features frozen after the 2026-11-30 pass (notifications, members/allocation, chat history,
      change history, multi-model routing, storage honesty, explainer video).
- [x] One deployable branch (`main`).
- [x] Release gate started and recorded in [EVALUATION-CHECKLIST.md](EVALUATION-CHECKLIST.md).
- [x] No dependency upgrades or refactors in the freeze window (only formatting and dead-code
      removal).

## T-30: repo

- [x] `README.md` matches the product, not the template (shipped vs designed is explicit).
- [x] Problem statement and enhanced PS are in `docs/discovery/`.
- [x] Solution design and visual direction are in `docs/discovery/`.
- [x] Build log is current (2026-11-30 entry appended).
- [x] Release report is written: [EVALUATION-CHECKLIST.md](EVALUATION-CHECKLIST.md) with a waivers
      table.
- [x] Demo script and credentials are in `docs/discovery/10-demo-script.md`.
- [x] No `.env`, secrets, or real customer data in git history (only `.env.example` is tracked; the
      local `.env` used for e2e is gitignored).
- [x] `.env.example` lists every required variable, including the optional multi-model routing block.
- [ ] The repo builds from a fresh clone — build was run in this working tree. Owner action: clone
      into a temp directory, `npm install`, `npm run build`.
- [x] `npm run test:coverage`: 59 files / 541 tests pass and coverage ≥ 95% on statements, branches,
      functions, and lines (99.88 / 98.17 / 100 / 99.88).
- [ ] Commit history is meaningful; the submission commit matches the tested commit — commit the
      2026-11-30 working tree, then re-run `npm run release:check` on that commit.
- [x] `docs/EVALUATION-CHECKLIST.md` has no unexplained unchecked item (waivers table explains each).

## T-30: scored deliverables

- [ ] GitHub repository link points to the public repo — owner action (repo URL is not configured
      here).
- [ ] Presentation slide deck link explains business value, architecture, competitive advantage, and
      roadmap — deck assets exist under `docs/demo/`; publish the link before submission.
- [ ] Video demo URL is 3–5 minutes and shows working functionality and key user flows — the
      rendered MP4 and narration script are produced in `video/`; upload before submission.
- [x] Solution architecture abstract is formatted text, ≤ 1000 words, covering the problem,
      technological innovations, and system design (`docs/ARCHITECTURE-ABSTRACT.md`).
- [ ] Every link opens from a clean browser session before submission — owner action after the URL
      is published.

## T-30: deploy

- [ ] Deployed URL is live over HTTPS — no deployment is configured in this environment.
- [ ] Health endpoint returns `200` on the deployment.
- [ ] Demo account or demo mode works on the deployment.
- [ ] Golden path works on the deployed build.
- [ ] RBAC boundary works on the deployed build.
- [ ] One transactional email is delivered (local Mailpit path is verified; hosted provider needs
      owner credentials).
- [ ] Email cron is scheduled and returns success.
- [ ] Security headers are present on the deployment.
- [x] Rollback path is known and documented ([DEPLOYMENT.md](DEPLOYMENT.md)).
- [ ] The deployed build matches the tested commit.

Owner inputs still needed for deploy: Supabase URL/keys, OAuth apps (Google/Microsoft), Microsoft
Graph app + site/drive, Resend verified sender, real regulator source URLs, and the official
Hexaware logo. Missing inputs show an honest “Not configured” state.

## T-20: demo

- [x] 3-minute script finalized (extends to a 5-minute explainer for the video).
- [x] Demo data seeded deterministically (`npm run db:seed`: 7 documents, 5 policies, 4 controls,
      807 findings, 12 data fields, 2 watch sources).
- [x] Email inbox or Mailpit open and verified (2026-11-28 build log; local stack in
      `docker-compose.yml`).
- [ ] Slides exported as PDF — owner action.
- [ ] Fallback recording recorded and playable — `video/policypulse-explainer.mp4` rendered
      (300 s, 1280×720, H.264 + AAC; verified atom/track layout); confirm playback on the
      presentation machine.
- [ ] Browser and screen share tested — owner action.
- [x] Q&A answers prepared (demo script Q&A section).
- [ ] Rehearsal one complete — owner action.
- [ ] Rehearsal two complete — owner action.

## T-10: submission

- [ ] Project title and tagline final — “PolicyPulse — regulatory change, reviewed and on record”
      is the working title; owner confirms.
- [ ] Team names and roles final — owner action.
- [x] Description is accurate and free of invented metrics (shipped vs designed is explicit;
      unmeasured performance claims are marked as waivers).
- [ ] Repository link and deployed URL added — owner action.
- [ ] Demo video uploaded — owner action.
- [ ] Screenshots uploaded — screenshots exist under `video/shots/`; owner uploads.
- [x] Known limitations listed honestly (README scope + checklist waivers).
- [ ] Submission form opened early — owner action.
- [ ] Submission confirmed with a screenshot or receipt — owner action.

## Pre-submission cleanup: remove internal scaffolding

Development tooling (phase prompts, lane handoffs, runbooks) is not a submitted deliverable.

- [x] The repo contains no prompt/runbook folders or tool-specific handoff files (archived outside
      the repo on 2026-11-29).
- [x] No doc links to removed scaffolding; a search for those folder names returns nothing.
- [x] Unused shell/admin components were deleted (`app-shell.tsx`, `nav-config*.ts`,
      `components/admin/*`); no dangling references.
- [ ] `npm run check` is green after cleanup — re-run on the submission commit.
- [ ] Commit the deletions and push — owner action.
- [x] Do not run the cleanup before the build is finished — cleanup ran after the feature freeze.

## Final sign-off

| Area        | Owner          | Status |
| ----------- | -------------- | ------ |
| Product     | Owner          | Ready for review |
| Engineering | Build lane     | Gate green locally; commit pending |
| Design      | Build lane     | Ready |
| Security    | Build lane     | Audit pending in release gate |
| Demo        | Owner          | Script + video assets ready; rehearsal pending |
| Submission  | Owner          | Portal actions pending |

If a box cannot be checked, write the reason and the risk in the release report. Do not silently
skip it.
