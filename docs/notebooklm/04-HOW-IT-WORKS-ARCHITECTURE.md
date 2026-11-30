# 04 — How it works: architecture, verification, and security

This file explains the shipped system in plain English, with enough technical detail to answer
architecture questions. The guiding rule is simple: **deterministic where correctness matters, AI
where language fluency helps, and a human where accountability matters.**

## 1. The system in one picture

```text
Browser
  / (landing) -> /signin (demo personas) -> /app (server-rendered workbench)
    -> /api/* (same-origin, Zod, actor + RBAC, workspace scope)
    -> Prisma -> PostgreSQL 16
    -> /api/documents/:id/pdf -> authorized storage adapter -> PDF stream

Ingestion
  tracked source / uploaded PDF / pasted text
    -> allowlist + SSRF guard + size/time limits
    -> checksum dedupe
    -> clause parse (page + section)
    -> deterministic obligation extraction
    -> exact-substring verification
    -> policy/control mapping
    -> gap + severity + due date + redline + confidence
    -> document, clauses, obligations, findings in one transaction
    -> audit + notification; a scheduled watch run can also queue the owner digest

Assistant
  question -> BM25 (+ optional vectors) -> 1–6 passages
    -> Gemini grounded answer (strict JSON)
    -> verbatim citation check
    -> answer with citations, or refusal
    -> deterministic extractive fallback if the model is unavailable

Operations
  /api/cron/email   -> drain the outbox
  /api/cron/watch   -> fetch due regulator sources
  /api/cron/storage -> sync/cleanup storage
  /api/health       -> liveness + readiness
```

## 2. Application shape

- **One Next.js 15 App Router application** (`apps/web`) with React 19 server components and route
  handlers.
- **PostgreSQL 16 via Prisma 6** is the source of truth.
- **No separate agent service, vector database, or message broker** is required for the judged path.
- **Server-first UI:** data is read on the server, mutations go through same-origin API routes.
- **Stateless runtime:** no in-memory session or job state; safe to run multiple instances.
- **Local stack:** Docker Compose with Postgres (`:5433`), Redis, and Mailpit (`:8025`).
- **Hosted path:** Vercel for the app, Supabase Postgres (`:6543` pooler for runtime, `:5432` direct
  for migrations/seed), Vercel Cron for maintenance.

## 3. Request path and guardrails

Every request crosses the same layers:

1. **Same-origin check** for mutations.
2. **Zod validation** of the body, query, and params.
3. **Actor resolution** from an HMAC-SHA256-signed session cookie (httpOnly, SameSite=Lax, secure in
   production, eight-hour expiry).
4. **Server-side RBAC** using explicit permission strings, not client-supplied roles.
5. **Workspace scoping** from the session; a client-supplied workspace ID is never trusted.
6. **Rate limiting** on auth, upload, and write paths.
7. **Service call** with Prisma and a transaction where the write must be atomic.
8. **Response envelope**: success `{ data }`; failure a closed error envelope with a request ID and no
   stack, SQL, provider body, or secret.

Cross-tenant probes return **404**, not 403, so the app does not disclose that a record exists.

## 4. Ingestion path

### 4.1 Sources

- **Tracked regulator source**: a listing URL with allowed domains, a schedule, and an enabled/paused
  state. The watch discovers links, fetches documents, and detects changes.
- **Direct URL ingest**: an owner chooses a tracked source and a specific document URL.
- **Manual upload/paste**: the workbench accepts a text-based PDF or pasted text, plus regulator,
  title, reference, summary, source URL, and dates.

### 4.2 Safety

- **SSRF guard**: DNS/IP checks, private-range blocking, redirect cap, content/size caps, timeouts.
- **Allowlist**: the host must belong to the tracked source's allowed domains.
- **Checksum dedupe**: duplicate references and duplicate content are rejected.
- **PDF-only manual upload**: the file must start with `%PDF-`; non-PDFs are rejected.
- **Storage failure fails the job**: the app does not fake a successful upload.
- **No OCR**: a PDF without a readable text layer is sent to review, not guessed.

### 4.3 What is stored

- The regulator document row: regulator, title, reference, summary, source URL, published/effective
  dates, page count, checksum, status.
- The archived PDF bytes and storage metadata when storage is configured.
- Each clause with page number, section label, heading, order, and text.
- Each obligation with reference, plain language, action, audience, type, requirement JSON, SLA,
  extraction confidence, citation-verified flag, and critic notes.
- Each finding with severity, gap status, rationale, redline before/after, confidence, task fields,
  review status, reviewer, and dates.
- Audit row and notification; a scheduled watch run can also queue the owner digest email.

The document, clauses, obligations, findings, and audit row are written in a transaction. A partial
document does not publish.

## 5. The deterministic compliance engine

The engine lives in `apps/web/src/lib/compliance` and is the core of the product.

### 5.1 Parse

- Splits text into clauses, preserving page and section metadata.
- The clause text is the citation substrate. Every later quote must come from it.

### 5.2 Extract obligations

- Uses modal verbs (“shall”, “must”, “is required to”, etc.) and a number lexicon.
- Produces atomic obligations: what must be done, by whom, when, any threshold/SLA, and the exact
  quote.
- If a sentence is background commentary, it should not become an obligation.
- If no rule matches, the output is explicit rather than a fabricated guess.

### 5.3 Verify citations

- The quote must be a character-for-character substring of the stored clause.
- Minimum length: 12 characters.
- A failed verification is flagged in the UI and cannot masquerade as evidence.
- The same rule applies to grounded Q&A answers.

### 5.4 Map to the internal register

- Compares the obligation's tags, terms, and attributes with every policy and control.
- Records the match, score, and rationale.
- A low-scoring or missing match is shown as an uncovered obligation, not hidden.

### 5.5 Assess the gap

- Typed rules compare the obligation with the mapped policy/control attributes.
- Outputs:
  - gap status: `COMPLIANT`, `PARTIAL`, `GAP`, or `manual_review`;
  - severity: `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`;
  - due date;
  - a plain-language gap description;
  - a severity rationale;
  - a word-level redline.
- Example: internal incident reporting at 72 hours versus a regulator rule at 6 hours produces a
  CRITICAL gap and a redline changing the SLA.

### 5.6 Confidence

Confidence is a published weighted formula, not a model's opinion:

- **40%** citation verification;
- **35%** policy/control mapping score;
- **25%** rule certainty.

The UI shows the components, so a reviewer can see why the score is what it is.

### 5.7 Retrieval and data scan

- **Retrieval**: BM25 over synonym-collapsed, stemmed tokens, with label/kind boosts, a bigram bonus,
  a minimum-score gate, and 1–6 passages. Optional vector hits are fused when embeddings are
  available. Off-topic questions escalate instead of matching noise.
- **DPDP scan**: deterministic over a 12-field catalog, checking sensitivity, encryption, and consent.

## 6. Where AI is allowed

### 6.1 Grounded policy Q&A

- Retrieval finds the passages.
- Gemini receives the question and escaped `<passage>` blocks as untrusted data.
- The response is strict JSON (response schema; temperature 0.2; bounded output; timeout; one retry
  on 429/5xx).
- Every returned citation must be a verbatim substring of its passage.
- If zero citations survive, the answer is a refusal, not an ungrounded answer.
- If the provider is unavailable or over quota, the deterministic retrieval answer is served and
  labelled as such.
- Answers are stored with citations, mode, model, latency, and prompt version.
- No prompt or document text is written to logs.

### 6.2 Optional embeddings

- Gemini embeddings can improve retrieval.
- The lexical path always works, so a missing key or exhausted quota degrades quality, not
  availability.
- The free tier can leave some vectors pending; the app records status and completes later.

### 6.3 Multi-model routing

- One registry resolves a model per logical agent role: assistant, extractor, verifier, summarizer,
  assigner, digest.
- Precedence: `LLM_AGENT_ROUTES` → `AGENT_MODEL_<AGENT>` → `ASSISTANT_MODEL` → a default Gemini
  flash model.
- An optional OpenAI-compatible gateway can be selected per agent by environment.
- Gemini is the default provider; `/app/architecture` shows the resolved routes.
- Only the assistant makes a live model call in this build. The other labels are routing
  placeholders, not autonomous agents. No agent can approve a finding or publish a policy.

### 6.4 What AI does not do

- It does not decide the legal outcome.
- It does not bypass quote verification.
- It does not edit the policy register.
- It does not create external tickets.
- It does not operate on scanned images without a text layer.

## 7. Identity, roles, and tenancy

### 7.1 Identity

- Seeded users and memberships in PostgreSQL.
- HMAC-SHA256-signed session cookie, httpOnly, SameSite=Lax, secure in production, eight-hour expiry.
- `sessionVersion` is bumped on sign-out and on role change/removal, so old cookies stop working.
- Demo mode is explicitly labelled. It is not production SSO.
- Gmail OAuth is a separate integration for the sending mailbox; it is not app sign-in.

### 7.2 Roles

Four roles: OWNER, ADMIN, MEMBER, VIEWER. Permissions are explicit strings in
`src/server/auth/rbac.ts`.

- **OWNER**: all shipped permissions; can assign any role; can remove members except the last owner.
- **ADMIN**: operationally everything except workspace deletion/billing; can assign MEMBER/VIEWER and
  remove MEMBER/VIEWER; cannot touch OWNER.
- **MEMBER**: read, ask Q&A, run policy checks; cannot review, ingest, read audit, or run data scans.
- **VIEWER**: read-only; cannot ask Q&A or run policy checks.

Guards:

- no self-role-change;
- no self-removal;
- no removal of the last owner;
- no admin promotion of anyone to ADMIN/OWNER;
- every role/removal writes an audit row, bumps the session version, sends an email, and creates an
  in-app notification.

### 7.3 Tenancy

- Tenant tables carry `workspaceId` directly; child rows such as assistant messages inherit scope
  through their parent.
- Every read and write filters by the actor's workspace.
- Lists are cursor-paginated with bounded page sizes.
- Tenant list/detail indexes are workspace-first.
- A guessed ID from another workspace returns 404.
- Two workspaces are seeded so isolation is demonstrated, not just asserted.

## 8. Security controls

| Area | Control |
| --- | --- |
| Input | Zod at every boundary; Prisma parameterization; no string-built SQL. |
| Authorization | Server-side permission checks; workspace scoping; cross-tenant 404. |
| Sessions | HMAC-signed httpOnly cookie; Secure in production; SameSite=Lax; 8h; session-version bump. |
| Mutations | Same-origin check + rate limits. |
| Errors | `AppError` envelope; request ID; no stack, SQL, provider body, or secret. |
| Logs | Pino structured logs; cookies, authorization headers, emails, and reset links redacted; no prompt/document text. |
| Files | Authorized proxy; byte ranges; `no-store`; storage credentials never reach the browser. |
| Outbound fetch | Allowlist, SSRF guard, private-range block, redirect/size/time caps. |
| Secrets | Environment only; `.env` gitignored; no secrets in the client bundle. |
| Headers | nosniff, frame denial, referrer/permissions policies, COOP/CORP, HSTS in production; CSP is report-only in this build. |
| Email | Escaped variables, CRLF-stripped subjects, http(s)-only links, preferences, suppression, idempotency. |
| Dependencies | Production audit at high severity in the release gate; zero high/critical findings at the 2026-11-30 gate. |

### Honest security limits

- The CSP is **report-only**, not enforcing.
- There is no third-party penetration test in this build.
- Load and Core Web Vitals measurements were waived; the app is stateless and rate-limited, but
  throughput is not benchmarked.
- The demo sign-in is not production authentication.

## 9. Email, notifications, and outbox

- Business writes never send email inline. They write an `EmailMessage` row.
- A worker/cron drains the outbox with bounded attempts and idempotency keys.
- Templates are code-reviewed and versioned; the outbox stores variables, not rendered HTML.
- Preferences and suppression are checked before enqueue.
- In-app notifications are separate from email: per-user, workspace-scoped, deduped, best-effort.
- A notification failure never fails the review/ingest/policy write.

## 10. Storage and PDF evidence

- One primary and one fallback `StorageConnection` per workspace.
- Providers: SharePoint/OneDrive via Microsoft Graph, Google Drive, Supabase Storage.
- The storage adapter is selected server-side; credentials never reach the browser.
- The PDF proxy is authorized per workspace, supports HTTP range requests, and sends `no-store`.
- The finding always offers both the archived PDF and the original source URL.
- If storage is not configured, the app shows an honest state; it does not fake a file.
- The storage sync cron detects changes (stat → read → text checksum → re-index) and imports PDFs
  only; non-PDFs are visibly disabled with a reason.

## 11. Watch and scheduled work

- Tracked sources have a listing URL, allowed domains, schedule, and enabled state.
- A run fetches due sources, discovers links, extracts HTML/PDF text, segments clauses, and compares
  checksums.
- A changed document creates a `RegulatoryRevision` with a diff and summary.
- A new document can be ingested and produce findings.
- The cron route is secret-protected with a constant-time comparison and due-gating.
- The app does not run a second always-on job service; Vercel Cron (or an external scheduler) calls
  the routes.
- Local email drainage uses `npm run email:process`; Mailpit receives it.

## 12. Reliability and scalability

- Stateless app; multiple instances are safe.
- Cursor pagination, bounded page sizes, and workspace-first indexes.
- No N+1 query patterns on the main list/detail paths (queries are scoped and selected).
- External calls have timeouts and bounded retries.
- Retried writes are idempotent where it matters (email, notifications, watch runs).
- Health endpoint for liveness/readiness.
- Structured logs with request IDs; every 5xx logged server-side.
- Redis is an optional shared limiter; the in-memory default fails open if the store is unavailable.

**What is not measured:** load/throughput, LCP/INP/CLS, and automated axe/Lighthouse accessibility.
These are documented waivers, not hidden claims.

## 13. Deployment

### Local

```bash
npm install
npm run db:up          # Postgres :5433, Redis, Mailpit :8025
npm run db:push        # schema sync for the hackathon path
npm run db:seed        # real corpus + demo personas + register
npm run dev            # http://localhost:3000
npm run email:process  # drain the outbox into Mailpit
```

Copy `.env.example` to `apps/web/.env` first. The seed is idempotent. The demo personas are the
judged sign-in path.

### Hosted

- App: Vercel, root `apps/web`.
- Database: Supabase Postgres; `DATABASE_URL` uses the transaction pooler, `DIRECT_URL` the direct
  connection for migrations/seed.
- Cron: Vercel Cron hits `/api/cron/email`, `/api/cron/watch`, `/api/cron/storage`.
- AI: `GEMINI_API_KEY` is server-only; model and enablement come from env.
- Storage: Supabase/Graph/Drive credentials are env-only.
- Rollback and migration steps are in `docs/DEPLOYMENT.md`.

## 14. Why this architecture

The brief suggested a multi-agent graph, a separate vector database, FastAPI, and a PDF layout parser.
The build chose a modular monolith with deterministic stages for four reasons:

1. **Provability.** A compliance output must be reproducible and auditable. Deterministic rules make
   the same input produce the same finding.
2. **Citation safety.** The risky part is not the prose; it is the quote. Exact-substring
   verification is easier to guarantee in a controlled pipeline.
3. **Operability.** One app, one database, one authorization model, one deployment. No extra service
   to fail during a demo or an audit.
4. **Honesty.** If a model is not needed for a step, using one would add failure modes without adding
   accountability. The app uses AI only where it can verify the output.

## 15. Known gaps and deliberate limits

- No OCR of scanned PDFs; low-text pages go to review.
- No production SSO; demo personas are used.
- No seven-role matrix, departments, per-person overrides, or separate admin console.
- No new-user invitation flow; member roles/removal only.
- No Jira/ServiceNow integration.
- No autonomous policy publishing or legal advice.
- DPDP scan is over a seeded 12-field catalog, not a live database.
- Live watch, Gmail delivery, and SharePoint/Drive probes depend on external sites and credentials.
- Gemini quotas can force the deterministic retrieval fallback; the UI labels it.
- CSP is report-only.
- Load, Core Web Vitals, and automated accessibility audits are waivers.
- The audit trail is append-only in the application; it is not a cryptographic ledger.
