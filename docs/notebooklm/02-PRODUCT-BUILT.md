# 02 — What we built exactly

**Build status:** shipped build in this checkout, dated **2026-11-30**. The workspace is a real
Next.js application backed by PostgreSQL. It is not a clickable mock. The features below are present
in the code paths and, where noted, exercised by automated tests or live smoke runs.

**Stack:** Next.js 15 App Router, React 19 server components, TypeScript strict, PostgreSQL 16,
Prisma 6, Tailwind 4, Zod, Vitest, Playwright, Pino. Local development uses Docker Compose
(Postgres, Redis, Mailpit). The hosted path is Vercel + Supabase Postgres.

## 1. The product in one workflow

PolicyPulse turns a regulator document into a reviewed, owned, auditable action.

```text
Source (real PDF / URL)
  -> ingest with allowlist + SSRF guard + checksum dedupe + original source stored
  -> parse into clauses with page and section
  -> extract atomic obligations (what, who, when, threshold/SLA, exact quote)
  -> verify each quote is an exact substring of the stored clause
  -> map the obligation to an internal policy and/or control, with a score and rationale
  -> compute gap status, severity, due date, and a word-level redline
  -> human review: approve / approve with edits / reject with a reason
  -> review event + audit row + notification fan-out + (on approval) queued email
  -> task allocation, change history, findings evidence export, posture view
```

The app never publishes a policy. The decision is recorded; the register is untouched.

## 2. The six stages in detail

| Stage | What happens | Is AI involved? |
| --- | --- | --- |
| 1. Ingest | A tracked regulator source is fetched, or an owner uploads a text-based PDF / pastes text through the workbench. URL fetches pass an allowlist and SSRF guard. Documents are checksum-deduped. The original source URL and, when configured, the archived PDF are kept. | No. |
| 2. Parse and extract | The text layer is split into clauses with page and section metadata. A deterministic extractor uses modal verbs and a number lexicon to produce atomic obligations: type, action, audience, SLA/threshold, and the exact quote. | No in the shipped routes; deterministic rules. |
| 3. Verify | The quote must be a character-for-character substring of the stored clause (minimum 12 characters). An unverified quote is flagged and cannot be presented as evidence. | No. |
| 4. Map | The obligation is scored against the internal policy and control registers using tag, term, and attribute overlap. The match and its score are shown. | No. |
| 5. Assess | A typed gap rule compares the obligation with the mapped internal state and sets: gap status (`COMPLIANT`, `PARTIAL`, `GAP`), severity (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`), due date, a plain-language rationale, and a word-level redline. If no rule matches, the output is `manual_review`, not a guess. | No. |
| 6. Review | OWNER or ADMIN approves, approves with edits (replacement wording), or rejects with a reason of at least 10 characters. The finding update, review event, and audit row commit together. Re-review returns 409. Approval queues a remediation email to the task owner when one is assigned. Every decision writes an audit row and fans out an in-app notification to other owners/admins. | No decision is made by AI. |

**Common confusion: AI extraction versus deterministic extraction.** Some older documents use the
phrase “Gemini-verified extraction.” In this build, the live ingestion routes and the seeded corpus
use **deterministic extraction**. A verified Gemini extraction module exists in the codebase with
tests and a deterministic fallback, but it is not the judged path. Gemini is shipped for **grounded
policy Q&A** and optional **embeddings** for retrieval. Treat the core extraction and gap logic as
deterministic; treat the assistant as grounded AI with a deterministic fallback.

## 3. Screen-by-screen map

### Public and entry

| Route | What it is |
| --- | --- |
| `/` | Public landing page. Explains the problem, shows the IRDAI six-hour example, and includes an interactive redline preview. |
| `/signin` | Sign-in. Shows SSO entry points (designed, not wired) and a clearly labelled demo role picker. The demo path is the judged path. |
| `/platform` | An earlier build-process page kept in the repo. It is not part of the compliance product workflow. Do not confuse it with the workbench. |

### Workbench

| Route | What it shows |
| --- | --- |
| `/app` | Overview: pending review, reviewed findings, circulars analyzed, citable clauses, DPDP risk fields, compliance posture score, overdue alerts, charts, and recent work. |
| `/app/circulars` | Stored regulator documents with regulator, reference, status, clause count, finding count, and ingestion date. |
| `/app/circulars/new` | Ingestion workbench: choose a regulator, title, reference, summary, source URL, published/effective dates, and upload a text-based PDF or paste text. |
| `/app/circulars/[id]` | Archived PDF via the authorized proxy, original source link, clause explorer, finding list, and revision history. |
| `/app/findings` | Review queue, filterable by review status and severity. Ordered by severity and deadline. Cursor pagination. |
| `/app/findings/[id]` | The proof page: exact clause quote, page, section, source link, PDF link, action required, applicable audience, gap explanation, severity rationale, mapped policy/control and owner, word-level redline, confidence breakdown, task owner and deadline, review form, and review history. |
| `/app/policies` | Internal policy register with compliance assessment, last check, and mapped findings. |
| `/app/policies/[policyId]` | Policy text, check history, mapped findings, and a manual compliance check action for permitted roles. |
| `/app/assistant` | Grounded policy Q&A over stored clauses and the internal register, with citations, refusal behavior, and private thread history. |
| `/app/data` | DPDP data-discovery view over a 12-field catalog: sensitivity, encryption, consent, risk level. |
| `/app/watch` | Tracked regulator sources, on-demand watch run, source enable/disable, run history, detected revisions, and posture alerts. |
| `/app/audit` | Append-only audit trail with filters, plus the findings-evidence CSV export link, for owners/admins. |
| `/app/changes` | One workspace-scoped timeline: ingestions, revisions, review decisions, watch runs, policy checks, and team changes. Owner/admin only. |
| `/app/notifications` | Personal notification centre with unread count, mark one read, and mark all read. |
| `/app/settings` | Personal settings: profile summary, theme, and links to workspace settings (name editing is not exposed). |
| `/app/settings/email` | Email delivery status, Gmail mailbox connection, and test send. |
| `/app/settings/storage` | Storage provider connections: SharePoint/OneDrive, Google Drive, Supabase Storage; primary and fallback; browse/import; live probe. |
| `/app/settings/members` | Workspace members, roles, open task load, role change, and removal. |
| `/app/architecture` | Live transparency page: pipeline diagram, guardrails, six agent model routes, session/tenant boundary, and the signed-in user's permission set. |

## 4. Feature catalog

### 4.1 Ingestion and sources

- Tracked regulator sources with a listing URL, allowed domains, schedule, and enabled/paused state.
- On-demand watch run and direct URL ingest from a tracked source.
- Manual PDF upload or pasted text through `/app/circulars/new`, with required metadata.
- SSRF guard, domain allowlist, redirect cap, size cap, timeout, and content checks.
- SHA-256 checksum dedupe by reference and by content.
- The original source URL is retained and shown next to the archived PDF.
- Storage upload when a storage connection is configured; a storage failure fails the job rather than
  pretending success.
- PDF proxy (`/api/documents/[id]/pdf`) is authorized, supports byte ranges, and sends `no-store`.

### 4.2 Extraction and verification

- Clause segmentation with page numbers and section labels.
- Atomic obligation extraction: action, audience, obligation type, SLA/threshold, exact quote.
- Exact-substring verification with a 12-character minimum.
- A visible “Citation verified” or “Citation flagged” state on each finding.
- Deterministic behavior: the same text and register produce the same result every run.
- Low-text pages go to review rather than being guessed; manual non-PDF uploads are rejected with a visible reason.

### 4.3 Mapping, gap, and redline

- Policy and control registers with codes, titles, sections, text, tags, attributes, owners, and
  system names.
- Mapping score based on tag, term, and attribute overlap, with the rationale visible.
- Gap status: compliant, partial, gap, or manual review.
- Severity: CRITICAL, HIGH, MEDIUM, LOW, set by typed rules, not by a model.
- Deadline derived from the obligation/rule.
- Word-level redline: removed text and added text, with copy support.
- Confidence breakdown: 40% citation verification, 35% mapping score, 25% rule certainty.

### 4.4 Findings and review

- Filterable queue by review status and severity.
- Proof page with source clause, page, section, regulator, source URL, PDF link, action, audience,
  gap explanation, severity rationale, mapped policy/control, redline, confidence, task, and history.
- Three review actions:
  - **Approve draft**: accept the drafted wording; if a task owner is assigned, queue the remediation email.
  - **Approve with edits**: replace the draft with the officer's wording (12–2000 characters).
  - **Reject**: send it back with a written reason of at least 10 characters; no task is queued.
- A second review of the same finding returns 409.
- The review update, review event, and audit row are written in one transaction.
- Every decision fans out an in-app notification to other owners/admins; an approval with a task
  assignee queues a remediation email through the outbox.
- The finding shows that approval does **not** modify the policy register.

### 4.5 Policy checks

- Manual check on any policy, available to owners, admins, and members (the HR persona uses this).
- Records a point-in-time `PolicyCheck` with result, score, and counts.
- Shows the check history and mapped findings on the policy page.
- When gaps exist, queues a `policy.check.alert` email to the policy owner and workspace owner.
- When the mapped obligations are met, the summary says so instead of implying missing data.

### 4.6 Regulatory watch

- Tracked sources seeded for RBI (enabled) and IRDAI (paused on purpose because the listing mixes
  scanned and regional-language PDFs).
- Scheduled and manual runs.
- Safe fetch with DNS/IP guard, allowlist, redirect cap, size/timeout caps.
- HTML text and PDF extraction.
- Clause segmentation and deterministic `<REGULATOR>-<SLUG>-<HASH>` references for fetched documents.
- Checksum-based revision detection with a word diff and summary.
- Run history and source status.
- Cron endpoint (`/api/cron/watch`) with a constant-time secret check and due-gating per source.
- Watch events feed notifications, the change history, and the weekly digest.

### 4.7 Grounded policy Q&A

- Hybrid retrieval: BM25 over synonym-collapsed, stemmed tokens plus optional vector hits; label and
  kind boosts; bigram bonus; minimum-score gate; 1–6 passages.
- Grounded path: Gemini receives the question and escaped `<passage>` blocks, returns structured JSON,
  and every citation must be a verbatim substring of its passage. Zero surviving citations is a
  refusal, not an ungrounded answer.
- Deterministic extractive fallback when Gemini is unavailable or over quota.
- Private chat history per user and workspace: resume, rename, delete, with stored citations, mode,
  model, latency, and prompt version.
- The UI labels whether an answer was grounded or retrieval-only.
- Off-topic questions escalate instead of matching noise.

### 4.8 DPDP data discovery

- A deterministic scan over a catalog of 12 fields across customers, payments, claims, marketing,
  analytics, and HR.
- Checks three observed facts: sensitivity, encryption at rest, and whether consent is recorded.
- Assigns a risk level and cites the DPDP context.
- The catalog is seeded demo data; it is not a live connection to a customer database.

### 4.9 Notifications

- Per-user, workspace-scoped in-app notifications.
- Event fan-out for ingestion, review decisions, watch runs, policy checks, member changes, and task
  allocation.
- Dedupe key prevents duplicate notices.
- Best-effort writes: a notification failure is logged and never fails the business write.
- Bell with unread count, notification page, mark one/all read, `aria-live` announcements.

### 4.10 Team management and allocation

- Members page with name, email, role, joined date, open task count, and self marker.
- Role change and removal are owner/admin actions:
  - OWNER can assign any role and remove members, except the last owner.
  - ADMIN can assign MEMBER/VIEWER and remove MEMBER/VIEWER; cannot touch OWNER.
  - Self-role-change and self-removal are blocked.
  - A role change or removal bumps the user's session version, writes an audit row, sends an email,
    and creates an in-app notification.
- Creating brand-new users / sending invitations is **not exposed** in this build. The permission
  string exists, but the judged workspace uses seeded personas.
- Batch task allocation:
  - modes `least_loaded` and `round_robin`;
  - deterministic fairness;
  - optional reassignment;
  - cap of 100 findings per batch;
  - one audit row per batch, assignment notifications, and grouped idempotent emails.

### 4.11 Email

- Durable outbox table; no inline send inside the business transaction.
- Providers: SMTP (Mailpit locally), Resend, Gmail API via OAuth.
- Gmail OAuth flow with encrypted access/refresh tokens, status, scope, expiry, revoke, and test.
- Template variables escaped; CRLF stripped from subjects; only http(s) links; plain-text fallback.
- Preferences and suppression list honored; idempotency key prevents duplicate sends.
- Cron route drains the outbox; local `npm run email:process` drains it into Mailpit.
- Email templates include welcome, remediation task, member role change/removal, policy check alert,
  watch digest, notification digest, and test. The notification-digest template has no scheduled
  producer in this build.

### 4.12 Storage

- One primary and one fallback connection per workspace.
- Providers: SharePoint/OneDrive via Microsoft Graph, Google Drive, Supabase Storage.
- Graph folder link resolution; Drive service-account support; ranged reads.
- Browse and import from storage; imports are PDF-only with a visible reason for non-PDFs.
- Storage sync cron with change detection (stat → read → text checksum → re-index).
- Honest “not configured” states; no fabricated listing or upload.
- Every change is audited.

### 4.13 Governance and evidence

- Append-only audit trail, owner/admin only.
- Unified change-history timeline across ingestions, revisions, reviews, watch, policy checks, and
  member changes.
- CSV export of findings, with formula-injection protection.
- Weekly owner digest email with posture and overdue escalation.
- Workspace posture score: only items awaiting sign-off lower the score; approved/rejected work is
  excluded.
- Overdue alerts on the overview.

### 4.14 Transparency and UX

- `/app/architecture` shows the live pipeline, guardrails, six agent model routes, the session/tenant
  boundary, and the signed-in user's active permission set.
- Light and dark modes.
- Responsive from 320px to 1440px.
- Loading, empty, error, and unauthorized states on data views.
- Keyboard focus, reduced motion, no color-only severity, accessible labels.
- Brand tokens: Hexaware blue `#3C2CDA` and Manrope.

## 5. Roles and permissions

The app ships four database-backed roles enforced on the server in
`apps/web/src/server/auth/rbac.ts`. The UI mirrors permissions, but the server is the authority.

| Capability | OWNER | ADMIN | MEMBER | VIEWER |
| --- | --- | --- | --- | --- |
| Read circulars, findings, policies, watch | Yes | Yes | Yes | Yes |
| Read member list | Yes | Yes | Yes | Yes |
| Ingest documents / run watch | Yes | Yes | No | No |
| Review findings (approve/edit/reject) | Yes | Yes | No | No |
| Run a policy check | Yes | Yes | Yes | No |
| Ask grounded policy Q&A | Yes | Yes | Yes | No |
| DPDP data scan | Yes | Yes | No | No |
| Read audit trail / change history | Yes | Yes | No | No |
| Export findings evidence CSV | Yes | Yes | No | No |
| Manage members | Yes (any role) | Yes (member/viewer only) | No | No |
| Manage email/storage settings | Yes (Gmail connect is owner-only) | Yes (storage and test send; Gmail connect is owner-only) | No | No |
| Read the architecture page | Yes | Yes | Yes | Yes |

Notes:

- A MEMBER can read the review queue and prepare material, but cannot record a review decision.
- A VIEWER is read-only and cannot ask the assistant or run a policy check.
- An ADMIN cannot change or remove an OWNER, and the last OWNER cannot be removed.
- The seven-role matrix, departments, per-person overrides, and a separate admin console are
  **designed, not shipped**.

## 6. What a real session looks like

### Owner: review a critical finding

1. Open `/app`. See pending review, critical count, posture score, and overdue alerts.
2. Open `/app/findings?review=pending&severity=CRITICAL`.
3. Open the IRDAI six-hour finding.
4. Read the exact clause, page, source URL, mapped policy, gap explanation, severity rationale,
   redline, confidence breakdown, and task owner.
5. Choose **Approve draft** or **Approve with edits**, add a note, submit.
6. See the decision and review history. The audit row is in `/app/audit`; the notification goes to
   other owners/admins. If a task owner is assigned, the approval queues an email.
7. Open `/app/changes` and `/app/audit` to show the proof trail.

### Analyst: answer a policy question

1. Open `/app/assistant`.
2. Ask a question covered by the corpus.
3. Read the answer, the cited passages, and the mode label.
4. Ask an off-topic question; see the refusal/escalation.
5. Rename or delete the thread; reopen it later.

### Admin: distribute remediation work

1. Open `/app/findings` and select findings.
2. Allocate tasks with `least_loaded` or `round_robin`.
3. See the batch audit row, assignment notifications, and grouped emails.
4. Open `/app/settings/members` to see open task load and change a role.

### Auditor: read-only oversight

1. Sign in as the board audit persona.
2. Read circulars, findings, policies, and watch status.
3. Confirm that review, ingest, Q&A, data scan, and audit are unavailable.
4. Switch to the second tenant and see an empty workspace.

## 7. Where AI is and is not used

| Area | AI? | Guardrail |
| --- | --- | --- |
| PDF text extraction | No | `unpdf` text layer; low-text pages go to review. |
| Clause and obligation extraction | No in shipped routes | Deterministic modal-verb rules, exact quote. |
| Quote verification | No | Exact substring, minimum 12 characters. |
| Policy/control mapping | No | Tag/term/attribute overlap with a score. |
| Gap and severity | No | Typed rules; `manual_review` when no rule matches. |
| Redline | No | Word-level diff. |
| Grounded Q&A | Yes, Gemini | Retrieved passages, escaped input, strict JSON schema, verbatim citation check, refusal on zero citations, deterministic fallback. |
| Embeddings / retrieval | Optional | Gemini embeddings when configured; BM25 lexical path always works. |
| Multi-model routing | Optional | One registry for six logical agent labels; Gemini default; OpenAI-compatible gateway by env. Only the assistant makes a live model call in this build; the other labels are routing placeholders. |
| Review decision | No | Authorized human only. |

**Six logical agent routes** (shown at `/app/architecture`): assistant, extractor, verifier,
summarizer, assigner, digest. These are routing labels, not autonomous agents with independent
authority. Only the assistant currently calls a model at runtime; a verified Gemini extraction module
exists but is not wired into the live routes. No agent can publish a citation that fails verification
or approve a finding.

## 8. Integrations and configuration

| Integration | Shipped behavior | What is needed |
| --- | --- | --- |
| Gemini | Grounded Q&A; optional embeddings; optional extraction module in code | `GEMINI_API_KEY`; model allowlist via env. |
| OpenAI-compatible gateway | Optional per-agent routing | `OPENAI_COMPATIBLE_*` env. Gemini remains the default provider in this build. |
| SMTP | Outbox delivery; Mailpit locally | SMTP env. |
| Resend | Outbox delivery | `RESEND_API_KEY` and verified sender. |
| Gmail API | OAuth connect, encrypted tokens, test send, revoke | Google OAuth client + callback URL + encryption key. Real delivery needs the operator's mailbox. |
| Supabase Storage | Primary/fallback storage | Supabase URL/key/bucket. |
| SharePoint / OneDrive | Graph folder resolution and upload | Microsoft Graph app + site/drive/folder. |
| Google Drive | Service-account upload and ranged read | Drive key + folder. |
| Vercel Cron | Email, watch, storage maintenance | `CRON_SECRET`; schedules in `vercel.json`. |
| Redis | Optional shared rate limits | `REDIS_URL`; in-memory fallback. |

## 9. Data model in plain English

The schema has 24 Prisma models. The main groups:

| Group | Models | Purpose |
| --- | --- | --- |
| Identity and tenancy | User, Workspace, Membership | Who you are, which company you belong to, which role you hold. |
| Regulatory source | RegulatoryDocument, DocumentClause | The stored PDF/source, its checksum, and the exact clause text with page/section. |
| Internal register | InternalPolicy, InternalControl | The company's policies and controls, with owners, tags, and attributes. |
| Outputs | Obligation, Finding, ReviewEvent | What the rule requires, the gap against the register, and the immutable review history. |
| Governance | AuditLog, PolicyCheck, RegulatoryRevision | The append-only trail, point-in-time policy checks, and detected source changes. |
| Watch | RegulatorySource, WatchRun | Tracked pages and each watchdog execution. |
| Email | EmailMessage, EmailPreference, EmailSuppression, GmailAccount | Durable outbox, preferences, suppression, and Gmail OAuth account. |
| Storage | StorageConnection | Primary/fallback provider per workspace. |
| Collaboration | Notification, AssistantThread, AssistantMessage | Per-user notifications and private Q&A history. |
| Privacy scan | DataFieldScan | The 12-field DPDP catalog results. |

Every workspace read and write is scoped by `workspaceId`. Core tenant tables carry it directly;
child rows such as assistant messages inherit scope through their parent. A guessed ID from another
workspace returns 404 rather than revealing that it exists.

## 10. Operational plumbing

- Health endpoint at `/api/health` (liveness and readiness).
- Same-origin check on mutations.
- Rate limits on auth, upload, and writes.
- Structured logs with request IDs and redaction; no stack traces, SQL, provider bodies, or secrets
  leave the server.
- Security headers; CSP is report-only in this build.
- Outbox-only email; cron drains.
- Notifications are best-effort and never roll back a business write.
- Idempotency keys for email; dedupe keys for notifications; watch-run dedupe.
- Cursor pagination and workspace-first indexes on list queries.
- Stateless app; safe to run multiple instances; shared limiter has a documented Redis path.

## 11. Shipped, designed, and out

| Status | Items |
| --- | --- |
| **Shipped** | URL/PDF ingestion, deterministic extraction and verification, mapping, gaps, severity, redline, review with audit, four roles, member management, batch allocation, notifications, grounded Q&A with persistent history, DPDP scan, watch, policy checks, findings evidence CSV export, change history, email outbox with SMTP/Resend/Gmail, storage integrations, PDF proxy, posture, dark/responsive UI, multi-model registry (assistant live), cron maintenance. |
| **Designed, not shipped** | Supabase Auth SSO (Google/Microsoft/guest), seven-role matrix with departments and per-person overrides, separate admin console, new-user invitation flow, scheduled assignment reminders. |
| **Out of scope** | OCR for scanned PDFs, autonomous policy publishing, legal advice, payments, Jira/ServiceNow ticket creation, non-PDF manual ingestion, a second always-on job service, fabricated integrations or demo data outside the labelled demo workspace. |

For the detailed brief-to-build mapping, read `03-BUILT-ADDITIONALLY.md`.
