# PolicyPulse

Regulatory change, reviewed and on record. PolicyPulse is a role-scoped compliance workspace built on
the Hexaware brand system: a public circular or uploaded PDF becomes a stored, cited policy change
that the right people see, acknowledge, or reject with a mandatory note — and every decision is
audited.

> **Build status (2026-11-30):** the workspace in this checkout is the shipped build — real
> identity and DB-driven RBAC, live ingestion, verify-first extraction, email at every step, in-app
> notifications, persistent policy Q&A history, member management, change history, and dark mode.
> Evidence lives in [07-build-log.md](docs/discovery/07-build-log.md). No mock or unobserved result
> is claimed.

## What PolicyPulse does

- **Ingest real sources:** owners add tracked regulator sources and ingest by URL, or paste/upload a
  PDF through the workbench. Fetches pass SSRF and allowlist guards and keep the real source URL.
- **Extract deterministically, with optional groundings:** clauses, obligations, mappings, gaps, and
  redlines are computed by the deterministic engine. Gemini can draft answers over retrieved
  passages; every quote must be a verbatim substring of its source or the answer is rejected, and
  extractive retrieval remains the fallback.
- **Cite two ways:** every item shows **View PDF** (authorized proxy of the stored file) and **View
  source** (the original website); the reader chooses. A missing link is disabled with a reason.
  Policy Q&A answers carry the same citations and keep a private, renameable chat history.
- **Control access:** four DB-backed roles (owner, admin, member, viewer) with server-side
  authorization on every route and strict workspace isolation. Owners and admins manage roles and
  remove members; reviewers allocate remediation tasks to teammates in one batch.
- **Review on record:** approvals, rejects with a note, and every decision land in the audit trail,
  the change-history timeline, in-app notifications, and the durable email outbox.
- **Route the AI honestly:** six agent roles (assistant, extractor, verifier, summarizer, assigner,
  digest) resolve their model through one registry — Gemini by default, an optional
  OpenAI-compatible gateway by env. The live routing is shown at `/app/architecture`.
- **Fast, clean, dark:** server-first UI; light and dark themes; 320–1440px; real
  loading/empty/error/unauthorized states.

## Shipped vs designed

The shipped workbench in this checkout covers identity via signed demo personas, live URL/PDF
ingestion, deterministic verification, email via SMTP/Resend/Gmail, watch runs, data discovery,
audit, the notification centre, member management, persistent Q&A history, the change-history
timeline, multi-model agent routing, and Supabase Storage / SharePoint (Microsoft Graph) / Google
Drive connections. The remaining v2 design — Supabase Auth SSO, the seven-role matrix with
per-person overrides, departments, and a separate admin console — stays design intent in
[05-solution-design.md](docs/discovery/05-solution-design.md); do not present it as implemented.

## How it was built

Three parallel workstreams under frozen contracts: backend (schema, auth, RBAC, APIs, worker,
deploy), UI (routes, components, dark mode, responsive), and ingestion (fetch, PDF, storage,
extraction). Contracts and ADRs landed first so the streams merged without rewriting each other's
code; one integration owner ran the release gate. Slices and acceptance criteria:
[05-solution-design.md](docs/discovery/05-solution-design.md).

## Quickstart (full local stack)

Requirements: Node 22.12+, npm 10+, Docker Desktop.

```bash
npm install
npm run db:up          # Postgres :5433, Redis, Mailpit :8025
npm run db:push        # current v1 schema
npm run db:seed        # seeded demo corpus and personas
npm run dev            # http://localhost:3000
```

Open `/signin` and choose a seeded persona. Drain the outbox with `npm run email:process` and inspect
Mailpit at `http://localhost:8025`. Copy `.env.example` to `apps/web/.env` first; never commit it.

## Hosted target — Supabase + Vercel

- **Database:** Supabase Postgres via Prisma. `DATABASE_URL` uses the transaction pooler (`:6543`);
  `DIRECT_URL` uses the session/direct connection (`:5432`) for migrations and seed.
- **Identity:** signed demo personas (seeded users, HMAC session). Supabase Auth SSO for
  Google/Microsoft and guests is designed in ADR 0003 but not wired in this build.
- **Storage:** Supabase Storage, SharePoint/OneDrive via Microsoft Graph, and Google Drive through
  one per-workspace `StorageConnection` (primary + fallback). Secrets are env-only; see
  [STORAGE-SETUP.md](docs/STORAGE-SETUP.md) and ADR [0005](docs/decisions/0005-sharepoint-storage.md).
- **Worker:** Postgres outbox + Vercel cron hit `/api/cron/email`, `/api/cron/watch`, and
  `/api/cron/storage`; ingestion itself runs with the request. Local runs drain with
  `npm run email:process`.
- **AI:** Gemini key is server-only (dev in gitignored `apps/web/.env`, prod as a Vercel secret).
  Model and enablement come from env; no prompt or document text is written to logs. Policy Q&A
  questions are stored only in the signed-in user's private, workspace-scoped chat history, which
  they can rename or delete. Multi-model routing resolves per agent (`AGENT_MODEL_*`,
  `LLM_AGENT_ROUTES`, `ASSISTANT_MODEL`) and can send requests to an OpenAI-compatible gateway
  (`OPENAI_COMPATIBLE_*`); Gemini remains the default and only configured provider here — see ADR
  [0007](docs/decisions/0007-multi-model-agents.md).
- **Deployment:** Vercel root `apps/web`; see [DEPLOYMENT.md](docs/DEPLOYMENT.md) and ADRs
  [0002](docs/decisions/0002-supabase-vercel.md), [0003](docs/decisions/0003-supabase-auth-sso.md),
  [0004](docs/decisions/0004-gemini-verified-extraction.md),
  [0005](docs/decisions/0005-sharepoint-storage.md),
  [0006](docs/decisions/0006-worker-and-schedule.md),
  [0007](docs/decisions/0007-multi-model-agents.md).

Pending owner inputs: Supabase URL/keys, Google/Microsoft OAuth apps, Microsoft Graph app + site/drive,
Resend/verified sender, official Hexaware logo, guest policy, and the **actual source URLs** supplied
only through `INGESTION_SOURCE_URLS`. No regulator URL or selector is hardcoded. Missing inputs show
an honest “Not configured” state; they are never mocked.

## Architecture (shipped)

```text
Browser
  / (session router) → /signin (demo personas) → /app
    → /api/* (same-origin, Zod, actorCan, workspace scope) → Prisma → Postgres
    → /api/documents/:id/pdf → storage adapter (Supabase Storage) → PDF stream
```

Ingestion runs synchronously with the request (the Vercel cron routes drain the email outbox, watch
runs, and storage cleanup). URL/PDF input passes SSRF and allowlist guards, a checksum dedupe, storage
upload, extraction, exact-quote verification, and deterministic mapping/gap/redline before anything is
written. Gemini answers are verified the same way; if the provider is unreachable or over quota the
retrieval path answers with quoted clauses instead, and is labelled as such. Every citation shown to a
user exists in the stored source.

## Roles (shipped)

Four DB-backed roles enforced in `apps/web/src/server/auth/rbac.ts`:

| Role | Read | Ingest / review | Manage members | Audit | Email |
| --- | --- | --- | --- | --- | --- |
| OWNER | All | Yes | Yes (any role) | Yes | Yes |
| ADMIN | All | Yes | Yes (member/viewer) | Yes | Yes |
| MEMBER | Circulars, findings, policies, watch, assistant | Review only | — | — | — |
| VIEWER | Circulars, findings, policies, watch | — | — | — | — |

The seven-role matrix (compliance manager, manager, employee, auditor, guest, departments, per-person
overrides, admin console) is v2 design intent, not shipped — see
[05-solution-design.md](docs/discovery/05-solution-design.md). Member management
(`/app/settings/members`), the notification centre, and the change-history timeline are shipped on
the four shipped roles.

## Engineering guarantees

- TypeScript strict; Zod at every boundary; server-side authorization and `workspaceId` scoping on
  every tenant read/write; cross-tenant probes return 404.
- `AppError` + `fail(error, requestId)`; no stack, SQL, provider body, or secret leaves the server.
- Rejection requires a note (assignment, finding, or policy change); the note is stored, audited, and
  emailed.
- Outbox-only email: escaped variables, CRLF-stripped subjects, http(s)-only links, preferences and
  suppression, idempotency; no recipient addresses in logs.
- In-app notifications are per-user and workspace-scoped, deduped by a unique key, and written
  best-effort — a notification failure never fails the business write.
- Change history reads append-only audit rows plus revisions, review events, watch runs, and policy
  checks in one workspace-scoped timeline; Q&A history is scoped to `userId + workspaceId` and
  cross-tenant access returns 404.
- Ingestion is SSRF-guarded, allowlist-bound, size/timeout bounded, checksum-deduped; storage failure
  fails the job rather than faking success; unverified quotes never publish.
- File proxy is authorized, range-capable, `no-store`; storage credentials never reach the browser.
- Security headers, rate limits on auth/upload/write, structured redacted logs, audit on access/money/
  status/ownership changes.
- Every data view has loading, empty, error, and unauthorized states; severity never relies on color;
  keyboard, focus, contrast, 200% zoom, reduced motion, dark mode, and 320px are checks.
- Tests: unit for domain, RBAC, email, rate limits, verification, SSRF; e2e golden path, rejection
  guard, tenant isolation, mobile. `npm run test:coverage` enforces ≥95% per file; no waiver.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the app at `http://localhost:3000` |
| `npm run db:up` / `db:down` | Start / stop Postgres, Redis, Mailpit |
| `npm run db:push` | Current schema sync (hackathon path) |
| `npm run db:migrate` | Create a real migration before schema changes |
| `npm run db:deploy` | Apply migrations (Supabase/Vercel) |
| `npm run db:seed` | Idempotent demo workspace + roles + settings |
| `npm run email:process` | Drain the outbox into Mailpit |
| `npm run lint` / `typecheck` | ESLint / TypeScript |
| `npm run test` / `test:coverage` | Vitest / enforced thresholds |
| `npm run test:e2e` | Playwright (real local DB) |
| `npm run check` | Format + lint + types + unit + build |
| `npm run release:check` | Full release gate with a timed report |
| `npm run security:audit` | Production dependency audit (high) |

## Scope

**Shipped:** URL/PDF ingestion, Supabase Storage / SharePoint Graph / Google Drive with a
per-workspace primary + fallback connection, verified Gemini extraction with retrieval fallback,
four roles with server-side enforcement, member management, policy changes, batch task allocation +
mandatory rejection notes, email at each step (SMTP/Resend/Gmail), in-app notifications, persistent
policy Q&A chat history with citations, the change-history timeline, multi-model agent routing, PDF +
source citations, dark/responsive UI, and Vercel cron for outbox, watch, and storage maintenance.

**Designed, not shipped (v2):** SSO sign-in, the seven-role matrix with departments and per-person
overrides, and a separate admin console — see
[05-solution-design.md](docs/discovery/05-solution-design.md).

**Out:** OCR of scanned PDFs (unsupported pages go to review), autonomous policy publishing, legal
advice, payments, file formats other than PDF, a second always-on job service, and any fabricated
integration or demo data outside the labelled demo workspace.

## Documentation

- Design: [05](docs/discovery/05-solution-design.md) · visual direction
  [06](docs/discovery/06-visual-direction.md).
- Brand/visual: [BRAND.md](docs/BRAND.md), [DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md).
- Security/scalability/quality: [SECURITY.md](docs/SECURITY.md),
  [SCALABILITY.md](docs/SCALABILITY.md), [QUALITY-BAR.md](docs/QUALITY-BAR.md).
- Enterprise infrastructure & SRE (reference IaC for Azure Bicep, Terraform Azure/AWS/GCP, K8s):
  [INFRASTRUCTURE.md](docs/INFRASTRUCTURE.md), [infra/](infra/README.md),
  [RUNBOOK-INCIDENT.md](docs/RUNBOOK-INCIDENT.md), [DISASTER-RECOVERY.md](docs/DISASTER-RECOVERY.md).
- Build evidence: [07-build-log.md](docs/discovery/07-build-log.md).
- Demo runbook: [10-demo-script.md](docs/discovery/10-demo-script.md).
- NotebookLM briefing pack: [docs/notebooklm](docs/notebooklm/00-START-HERE.md) — self-contained
  business, product, architecture, evidence, and FAQ sources.

## License

MIT. Third-party licenses: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) and [`licenses/`](licenses).