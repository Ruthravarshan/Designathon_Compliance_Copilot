# 07 — Source map: where each claim comes from

This pack is a synthesis. If you want to verify a claim or go deeper, the table below points to the
canonical files in the repository. All paths are relative to the repo root.

## 1. Canonical product and business documents

| File | What it is best for |
| --- | --- |
| `README.md` | The front door: product summary, shipped vs designed, quickstart, roles, engineering guarantees, commands. |
| `docs/problem_statement.md` | The original hackathon brief: problem, minimum scope, bonus capabilities, suggested agents and stack, evaluation metrics. |
| `docs/demo/BUSINESS-BRIEF.md` | The plain-English business handoff: six-step workflow, requirement status, personas, honesty section, demo locations. |
| `docs/demo/PRESENTATION-SCRIPT.md` | The click-by-click demo presentation. |
| `docs/demo/EXPLAINER-5MIN.md` | Shot-by-shot script for the five-minute explainer, including the shipped-vs-designed claim list. |
| `docs/discovery/05-solution-design.md` | The v2 solution design: SSO/guests, seven-role matrix, departments, overrides, storage, worker, API, acceptance criteria. Treat unbuilt items as design intent. |
| `docs/discovery/07-build-log.md` | The chronological build evidence. The 2026-11-30 entry records notifications, members, allocation, history, multi-model routing, results, and the release gate. |
| `docs/EVALUATION-CHECKLIST.md` | The evaluation checklist with test counts, coverage, security, accessibility, performance, waivers, and gate commands. |
| `docs/ARCHITECTURE.md` | The technical architecture and module map. |
| `docs/ARCHITECTURE-ABSTRACT.md` | A concise v1 architecture abstract; some limits predate the shipped v2 features. |
| `docs/DATA-MODEL.md` | The data model orientation and conventions. Note: its seed section is older than the current seed; use `apps/web/prisma/seed.ts` for current seed facts. |
| `docs/SECURITY.md` | The security standard and threat model. |
| `docs/SCALABILITY.md` | Cursor pagination, indexes, stateless operation, Redis path. |
| `docs/QUALITY-BAR.md` | The quality and evidence standard. |
| `docs/TESTING.md` | The test strategy and commands. |
| `docs/DEPLOYMENT.md` | Local Docker, Supabase, Vercel, env matrix, cron, smoke, rollback. |
| `docs/STORAGE-SETUP.md` | SharePoint/Graph, Google Drive, and Supabase Storage setup. |
| `docs/GMAIL-OAUTH.md` | Gmail OAuth setup and behavior. |
| `docs/INFRASTRUCTURE.md` | Reference-only multi-cloud infrastructure and SRE posture. |
| `infra/README.md` | The IaC directory map and the “reference only, not applied” status. |
| `docs/decisions/` | ADRs: modular monolith, Supabase/Vercel, Supabase Auth SSO (designed), Gemini verified extraction, SharePoint storage, worker/schedule, multi-model agents. |

## 2. Code locations for the main claims

| Claim | Where to look |
| --- | --- |
| Deterministic compliance pipeline | `apps/web/src/lib/compliance/` (parse, extract, verify, mapping, gap, redline, qa, data-scan). |
| Ingestion and URL/PDF safety | `apps/web/src/server/ingestion/`, `apps/web/src/server/watch/`, `apps/web/src/app/api/documents/`, `apps/web/src/app/api/watch/`. |
| Review transaction and audit | `apps/web/src/server/compliance/service.ts` (`reviewFinding`). |
| Confidence formula | `apps/web/src/server/compliance/service.ts` (`confidenceBreakdown`) and `apps/web/src/lib/compliance/`. |
| RBAC and member guards | `apps/web/src/server/auth/rbac.ts`, `apps/web/src/server/compliance/service.ts` (`updateMemberRole`, `removeMember`). |
| Session cookie | `apps/web/src/server/auth/session.ts`. |
| Notifications | `apps/web/src/server/notifications/`, `apps/web/src/app/api/notifications/`, `apps/web/src/components/notifications/`. |
| Assistant history | `apps/web/src/server/assistant/`, `apps/web/src/app/api/assistant/threads/`, `apps/web/src/components/assistant-panel.tsx`. |
| Model registry | `apps/web/src/server/llm/registry.ts`, `apps/web/src/app/app/architecture/page.tsx`. |
| Email outbox and providers | `apps/web/src/server/email/`, `apps/web/src/app/api/integrations/gmail/`, `apps/web/src/app/api/cron/email/`. |
| Storage adapters | `apps/web/src/server/storage/`, `apps/web/src/app/api/storage/`, `apps/web/src/app/api/cron/storage/`. |
| Findings evidence export | `apps/web/src/app/api/export/findings/`. |
| Watch revisions | `apps/web/src/server/watch/`, `apps/web/src/app/app/watch/page.tsx`. |
| Seed corpus and personas | `apps/web/src/server/compliance/corpus.ts`, `apps/web/prisma/seed.ts`, `apps/web/prisma/fixtures/`. |
| Prisma schema | `apps/web/prisma/schema.prisma` (24 models, 19 enums). |
| Release evidence | `artifacts/release-report.md`, `artifacts/release-report.json`, `docs/discovery/07-build-log.md`. |
| Explainer video | `video/policypulse-explainer.mp4`, `video/explainer/`, `docs/demo/EXPLAINER-5MIN.md`. |
| Submission deck | `Submission/Code_Crafters_Hexaware_Mavericks_Hackathon.pptx`. |

## 3. How to verify the main claims yourself

```bash
# Install and run locally
npm install
npm run db:up
npm run db:push
npm run db:seed
npm run dev

# Quality gates
npm run format:check
npm run lint
npm run typecheck
npm test
npm run test:coverage
npm run test:e2e
npm run build
npm run security:audit
npm run release:check
```

Minimum prerequisites: Node 22.12+, npm 10+, Docker Desktop. Copy `.env.example` to `apps/web/.env`.
The seed needs Postgres; the e2e suite needs a seeded local database; the release gate needs Docker.

## 4. Reconciliation notes for older sources

If another document in the repository contradicts this pack, these are the known older snapshots:

| Older statement | Current fact |
| --- | --- |
| “Two real regulator PDFs are seeded.” | The current seed contains **seven** real PDFs. Earlier docs (including the business brief) were written when the corpus was two. |
| “672 findings.” | The latest verified reseed produced **807** findings. The count is generated; read the live screen. |
| “The role matrix is enforced but not owner-editable.” | The role **definitions** are code-defined. Member **assignments** (role changes/removal) are owner/admin-editable. The seven-role matrix is still design intent. |
| “Email at every step.” | Approvals queue a remediation email when a task owner is assigned; every decision writes an audit row and notifies other owners/admins in-app. Not every event sends an email. |
| “Per-user notification centre is designed next.” | The in-app notification centre is shipped as of 2026-11-30. The older explainer claim is stale. |
| “Gemini-verified extraction.” | The live routes and seed use deterministic extraction; Gemini is shipped for grounded Q&A and optional embeddings. A verified Gemini extraction module exists in code but is not the judged path. |
| “The app is live on Vercel.” | There is a Vercel + Supabase deployment path. The release checklist records deployed smoke as an owner action; verify any hosted URL before relying on it. |

## 5. How to use this pack

- **Only one file:** upload `02-PRODUCT-BUILT.md` for the exact product, or `01-BUSINESS-USE-CASE.md`
  for the business story.
- **Three files:** `01` + `02` + `03` gives business, product, and the honest scope.
- **Full understanding:** upload all eight files in this folder, then add any canonical docs you want
  to interrogate directly.
- **Audio overview:** the pack is written to be narrative enough for NotebookLM's audio summary, but
  the FAQ file is the best source for short answers.
