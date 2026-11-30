# 03 — Built beyond the brief, and what is honest to claim

This file answers three questions:

1. What did the original brief ask for?
2. What did we build that satisfies it?
3. What did we build **additionally** — beyond the brief — and what is still only design or out of
   scope?

The short answer: the team shipped the full minimum scope, all three bonus capabilities, a large set
of product/platform extras, and a production-style verification and deployment story. It did not
claim features it did not wire.

## 1. The original brief in one table

The brief asked for an “AI Regulatory Change & Compliance Copilot” for RBI, SEBI, IRDAI, and the DPDP
Act, 2023. It had four minimum-scope items and three bonus capabilities.

### Minimum scope

| # | Brief requirement | Status | What is real in the build |
| --- | --- | --- | --- |
| 1 | Ingest 3–5 regulatory PDFs and extract structured obligations with exact clause citations and a plain-language summary. | **Built, exceeded** | The current seed contains **7 real regulator PDFs**, parsed by the same extractor as live ingestion. Clauses keep page and section; obligations keep an exact quote and plain-language action. |
| 2 | Map obligations against a mock internal policy handbook and control register; flag gaps with severity and deadlines. | **Built** | Five seeded policies and four controls. Mapping uses tag/term/attribute overlap. Typed gap rules set status, severity, due date, and rationale. |
| 3 | Draft concrete action items for owners and exact policy wording updates (redlines). | **Built** | Word-level redline plus a task owner, notify address, and target date on the finding. Batch allocation distributes tasks. |
| 4 | Compliance officer review workbench with approve/edit/reject and an immutable audit trail. | **Built** | Server-enforced OWNER/ADMIN review. Approve, approve with edits, or reject with a reason. Review event and audit row commit in one transaction. The UI has no edit/delete for audit rows. |

### Bonus capabilities

| # | Brief bonus | Status | What is real in the build |
| --- | --- | --- | --- |
| 1 | Policy-grounded employee Q&A. | **Built** | Grounded Gemini answers with verbatim citations, refusal when evidence is missing, deterministic retrieval fallback, and private persistent chat history. |
| 2 | DPDP personal-data discovery. | **Built, scoped** | A deterministic scan over a seeded 12-field catalog checks sensitivity, encryption, and consent and assigns risk. It does not connect to a live customer database. |
| 3 | Autonomous regulator watchdog. | **Built, with honest limits** | Tracked RBI/IRDAI listing sources, safe fetch, checksum comparison, revision detection, run history, and a weekly cron. Live behavior depends on the regulator site and network. |

## 2. Additional product capabilities (beyond the brief)

These are not required by the brief. They were added to make the product usable as a workspace rather
than a single demo page.

### Collaboration and governance

| Capability | What it does | Why it matters |
| --- | --- | --- |
| In-app notification centre | Per-user, workspace-scoped, deduped notifications for ingestion, reviews, watch, policy checks, members, and allocation. Bell with unread count and mark-read. | People learn about work without refreshing a queue or relying on email. |
| Member management | List members, see open task load, change roles, remove members. Owner/admin escalation guards, last-owner protection, self-change blocks, session-version bump, audit, email, notification. | Access control is operable, not just a code table. |
| Batch task allocation | Assign findings to teammates with `least_loaded` or `round_robin`, deterministic fairness, 100-finding cap, one audit row per batch, grouped emails. | Remediation can be distributed without spreadsheet chasing. |
| Persistent Q&A history | Private threads per user and workspace, with citations, mode, model, latency, rename, delete, and resume. | Questions and evidence survive the session. |
| Unified change history | One timeline for ingests, revisions, reviews, watch runs, policy checks, and team changes. | Auditors and owners can see the whole workspace story. |
| Findings evidence CSV export | Findings evidence export with formula-injection protection. | The evidence pack can leave the app for an audit binder. |
| Weekly owner digest | Posture summary and overdue escalation email. | Governance happens on a cadence, not only when someone logs in. |
| Posture and overdue views | Workspace score, severity counts, overdue alerts. | Executives get a quick health signal without reading every finding. |

### Knowledge and sources

| Capability | What it does | Why it matters |
| --- | --- | --- |
| Real corpus of 7 PDFs | IRDAI and SEBI and RBI publications checked into the repo and parsed at seed time. | The demo is grounded in real regulator text, not fabricated excerpts. |
| Tracked regulator sources | Listing URL, allowed domains, schedule, enabled/paused, run history. | The watch is configurable and safe. |
| Direct URL ingestion | Ingest a specific document from an allowed source. | An analyst can act on a known circular without waiting for a crawl. |
| Revision detection | Checksum comparison, word diff, summary, revision history. | A changed source is visible as a change, not silently replaced. |
| PDF proxy + source link | Every finding offers the archived PDF and the original website. | The reader chooses the evidence format; both are authorized. |
| Policy checks | Manual point-in-time check per policy, with result, score, counts, history, and alert email. | Policy owners can prove coverage in their own area. |
| Grounded Q&A citations | Every answer carries the same citation discipline as findings. | The assistant cannot launder an unsupported claim. |

### Platform and operations

| Capability | What it does | Why it matters |
| --- | --- | --- |
| Four-role server RBAC | OWNER, ADMIN, MEMBER, VIEWER with explicit permissions. | The server decides, not the browser. |
| Multi-tenant workspaces | Two seeded workspaces; every query is workspace-scoped; cross-tenant probes return 404. | One deployment can serve separate entities safely. |
| Email outbox | SMTP, Resend, and Gmail OAuth providers; preferences, suppression, idempotency, cron drain. | Email is durable and does not fail the business write. |
| Enterprise storage | SharePoint/OneDrive via Graph, Google Drive, Supabase Storage; primary + fallback; browse/import; sync. | Regulated documents can live in the customer's chosen store. |
| Multi-model routing | One registry for six logical agent labels; Gemini default; optional OpenAI-compatible gateway. Only the assistant makes a live model call in this build. | The model is a configuration choice, not a rewrite. |
| Architecture transparency page | Live pipeline, guardrails, model routes, tenant boundary, active permissions. | A reviewer can see how the system is wired. |
| Dark mode and responsive UI | Light/dark, 320–1440px, loading/empty/error/unauthorized states, keyboard focus, reduced motion. | The workspace is usable by real teams. |
| Health, rate limits, security headers | `/api/health`, same-origin mutations, auth/upload/write limits, redacted structured logs. | Operable baseline, not just a demo. |

### Delivery and engineering extras

| Extra | What it is |
| --- | --- |
| Real, checked-in regulator PDFs | Seven PDFs, including 2026 RBI/SEBI material, parsed by the same extractor. |
| Two-tenant isolation demo | Northwind Assurance is seeded empty on purpose. |
| Automated test suite | 541 unit tests and 21 Playwright e2e tests; coverage thresholds at 95% per file. |
| Release gate | Format, lint, typecheck, unit, coverage, production build, e2e, and production dependency audit; READY on 2026-11-30. |
| Local Docker stack | Postgres, Redis, Mailpit; one-command seed and dev. |
| Hosted deployment path | Vercel + Supabase Postgres, with cron routes and environment documentation. |
| Reference infrastructure | Azure Bicep, Terraform for Azure/AWS/GCP, Kubernetes manifests, and SRE runbooks. **Reference only; not applied to live clouds.** |
| Explainer video | A five-minute, 1280×720 explainer with a shot-by-shot script and honesty labels. |
| Submission deck | A hackathon deck in `Submission/`. |

## 3. Deliberate deviations from the suggested stack

The brief suggested a particular stack. The build chose a different one for verifiability and time.
This is a design decision, not an accident.

| Brief suggestion | What the build uses | Why |
| --- | --- | --- |
| LangGraph or CrewAI for multi-agent orchestration | A single Next.js modular monolith with deterministic stages and one grounded Q&A path | Every output must be reproducible and every citation provable. A cyclic agent graph would add failure modes without adding legal accountability. |
| Docling / LlamaParse / PyMuPDF4LLM for layout-aware parsing | `unpdf` text extraction plus a deterministic clause parser | The judged corpus is text-based PDFs. Tables and scanned pages are acknowledged limits, not hidden. |
| Qdrant or ChromaDB plus BM25 | PostgreSQL data plus BM25 lexical retrieval and optional Gemini embeddings | Fewer moving parts; lexical retrieval always works; vectors are an enhancement, not a dependency. |
| FastAPI + PostgreSQL/SQLite | Next.js route handlers + Prisma + PostgreSQL | One application, server-rendered UI, one authorization model, one deployment. |
| Streamlit or Next.js split-screen | Next.js workbench with a full design system | The product needs real RBAC, audit, responsive UI, and a brand surface, not a demo dashboard. |
| GPT-4o / Claude / Gemini | Gemini by default; optional OpenAI-compatible gateway; model allowlist | The available key was Gemini. Routing is centralized so the provider can change without rewriting the product. |
| Jira/ServiceNow payloads | In-app remediation task + email outbox | No customer credentials were available, and a fake ticket would violate the honesty rule. |
| Auto-update the policy handbook on approval | Record the decision and, when assigned, queue the owner email | The brief's own guardrail says no autonomous publish. The app enforces it. |
| OCR of scanned PDFs | Out of scope; low-text pages go to review | Avoid inventing text and citations. |

## 4. Designed but not shipped

These appear in design documents and ADRs. They are **not** in the judged build. Do not present them
as implemented.

| Item | Status | What exists today |
| --- | --- | --- |
| Supabase Auth SSO (Google/Microsoft, guests) | Designed in ADR 0003 | Sign-in shows SSO entry points; the judged path is the labelled demo persona picker. Demo sessions are HMAC-signed seeded users. |
| Seven-role matrix (compliance manager, manager, employee, auditor, guest) | Designed in the v2 solution design | Four shipped roles: OWNER, ADMIN, MEMBER, VIEWER. |
| Departments and department-scoped views | Designed | Not in the schema or UI. |
| Per-person permission overrides | Designed | Not in the schema or UI. |
| Separate admin console | Designed | Workspace settings pages exist; no separate console. |
| Owner-editable permission matrix | Designed | Permissions are code-defined; member roles are editable. |
| New-user invitation flow | Design intent / permission stub | Member list, role change, and removal exist. There is no invite route or invite UI. |
| Scheduled assignment reminders | Design intent | Allocation sends assignment emails; a weekly watch digest exists; there is no separate reminder scheduler. |

**A note on “real identity.”** The build uses real seeded user rows, real database-backed
memberships, and a signed session cookie. That is real identity and real RBAC for the demo. It is not
production SSO. The README phrase “real identity” means “not a hardcoded client-side role,” not
“Google/Microsoft login is wired.”

## 5. Explicitly out of scope

- autonomous policy publishing;
- legal advice;
- payments or billing flows;
- file formats other than PDF for manual ingestion (the watch can read HTML pages);
- OCR of scanned documents;
- Jira/ServiceNow tickets;
- a second always-on job service (cron routes are used);
- fabricated integrations, demo customers, or benchmark numbers.

## 6. What is honest to claim

### Say this

- “The core extraction and gap logic is deterministic; Gemini is used for grounded Q&A with verified
  citations and a retrieval fallback.”
- “Every quote must be an exact substring of the stored source, or it is flagged.”
- “A human officer approves, edits, or rejects every finding; the app never publishes a policy.”
- “The audit trail is append-only in the app and has no edit/delete affordance.”
- “Every tenant query is workspace-scoped; a guessed ID returns 404.”
- “The demo uses seven real regulator PDFs; the latest verified seed produced 807 findings.”
- “The build has 541 unit tests, 21 end-to-end tests, and a READY release gate.”
- “Production SSO and the seven-role matrix are designed, not shipped.”

### Do not say this

- “The AI makes the legal decision.” It does not.
- “The app updates the policy automatically.” It does not.
- “The app is 100% accurate.” No such claim was measured.
- “The app has production SSO.” It does not; demo personas are used.
- “The app integrates with Jira/ServiceNow.” It does not.
- “The DPDP scan connects to a live database.” It scans a seeded 12-field catalog.
- “The storage/email integrations are fully proven in production.” Gmail delivery, live SharePoint,
  and live Drive probes need operator credentials; the local SMTP path was verified with Mailpit.
- “The multi-cloud IaC is deployed.” It is reference-only.
- “We have customer ROI or time savings.” No customer data or benchmark exists.

## 7. The one-paragraph answer to “what did you build?”

We built PolicyPulse, a shipped compliance workspace that ingests real regulator documents, extracts
and verifies cited obligations, maps them to an internal policy/control register, computes gaps,
severity, deadlines, and redlines deterministically, and requires an authorized human to approve,
edit, or reject each finding with an append-only audit trail. Beyond the brief's minimum and bonus
scope, we added notifications, member management, batch allocation, persistent Q&A history, change
history, policy checks, a weekly digest, email outbox with SMTP/Resend/Gmail, SharePoint/Drive/Supabase
storage, multi-model routing, a two-tenant isolation demo, a full test/release gate, and a five-minute
explainer. We deliberately did not fake production SSO, autonomous publishing, OCR, or Jira tickets;
those are designed or out of scope and labelled as such.
