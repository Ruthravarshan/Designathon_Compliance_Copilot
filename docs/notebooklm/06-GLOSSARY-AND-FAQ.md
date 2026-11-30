# 06 — Glossary and FAQ

## 1. Glossary

| Term | Plain meaning |
| --- | --- |
| **Regulator** | A body that issues binding rules: RBI, SEBI, IRDAI, MeitY (DPDP), and others. |
| **Circular / regulatory document** | A published rule, guideline, direction, or amendment. In the app it is stored with its source URL and, when possible, the archived PDF. |
| **Clause** | A section of the document with page and section metadata. The clause text is the citation substrate. |
| **Obligation** | One thing the regulation requires: the action, the audience, the timing/SLA, and the exact quote. |
| **Finding** | An obligation compared with the internal policy/control register, with the gap, severity, deadline, redline, confidence, and review state. |
| **Gap** | The difference between what the regulator requires and what the internal policy/control currently does. |
| **Gap status** | `COMPLIANT`, `PARTIAL`, `GAP`, or `manual_review`. |
| **Severity** | CRITICAL, HIGH, MEDIUM, or LOW, set by a typed rule, not by a model. |
| **Redline** | The proposed policy wording: removed text and added text. It is a draft, not a published change. |
| **Citation** | The exact source sentence, with page and section. |
| **Citation verification** | A check that the quote is a character-for-character substring of the stored clause (minimum 12 characters). |
| **Confidence** | A published weighted score: 40% citation verification, 35% mapping score, 25% rule certainty. |
| **Mapping** | Matching an obligation to an internal policy and/or control using tag, term, and attribute overlap, with a score and rationale. |
| **Policy register** | The company's internal policies, with codes, sections, text, owners, tags, and attributes. |
| **Control register** | The company's operational controls, with codes, descriptions, owners, systems, and attributes. |
| **Review event** | An immutable record of a review decision: actor, role, action, previous/updated state, comments, timestamp. |
| **Audit trail** | The append-only workspace log of security and business events. The UI has no edit/delete. |
| **Workspace / tenant** | One company's isolated data boundary. Tenant tables carry `workspaceId` directly; child rows inherit scope through their parent. |
| **RBAC** | Role-based access control: the server decides what a role may do. |
| **OWNER / ADMIN / MEMBER / VIEWER** | The four shipped roles. See the permission matrix in `02-PRODUCT-BUILT.md`. |
| **Outbox** | A durable email queue table. A request writes a row; a worker sends it later. |
| **Notification** | A per-user, workspace-scoped in-app message, with a dedupe key. |
| **Watch** | The scheduled or manual check of tracked regulator pages for new documents or changes. |
| **Revision** | A detected change to a stored document, with a checksum comparison, diff, and summary. |
| **Policy check** | A point-in-time assessment of one policy against its mapped obligations, with a result and score. |
| **DPDP** | India's Digital Personal Data Protection Act, 2023. |
| **DPDP scan** | A deterministic check of a seeded 12-field catalog for sensitivity, encryption, and recorded consent. |
| **Grounded answer** | An assistant answer whose citations are verbatim passages from the retrieved sources; zero verified citations means refusal. |
| **Retrieval fallback** | A deterministic answer built from retrieved passages when the model is unavailable or over quota. |
| **Embedding** | A vector representation used to improve retrieval. Optional; the lexical path works without it. |
| **Agent route** | A logical label (assistant, extractor, verifier, summarizer, assigner, digest) that resolves a model from the registry. Only the assistant makes a live model call today; the others are routing placeholders, not autonomous decision-makers. |
| **Deterministic** | The same input produces the same output; no model call is required for the result. |
| **SSRF** | Server-side request forgery: tricking the server into fetching an internal address. The app blocks private ranges and off-allowlist hosts. |
| **Allowlist** | The set of domains a tracked source is allowed to fetch from. |
| **Checksum** | A hash of content used to detect duplicates and changes. |
| **Idempotency** | A property where retrying the same write does not create a duplicate (for example, an email idempotency key). |
| **HMAC session** | A signed cookie that proves the session data was issued by the server. |
| **CSP** | Content Security Policy. In this build it is report-only, not enforcing. |
| **Seed / demo persona** | Data created by `db:seed` for the demo workspace. It is labelled demo data, not a real customer. |
| **Manual review** | An explicit “no rule matched” outcome instead of a guess. |
| **Posture score** | A workspace health score where only items awaiting sign-off lower the score. |
| **Allocation** | Batch assignment of remediation tasks to teammates, with `least_loaded` or `round_robin` fairness. |
| **Change history** | One timeline combining audit rows, revisions, reviews, watch runs, policy checks, and member changes. |

## 2. FAQ

### Business and value

**What is PolicyPulse in one sentence?**
A compliance workspace that turns a real regulator PDF into a cited gap, an editable redline, and a
recorded human decision.

**What problem does it solve?**
The expensive compliance failure is an indefensible decision: a paraphrase with no clause, a severity
with no reason, and a review with no audit trail. PolicyPulse keeps the proof and the human decision.

**Who is it for?**
Regulated Indian financial and data-handling companies: insurers, banks, NBFCs, securities
intermediaries, asset managers, fintechs, and any group with compliance, risk, infosec, legal, and
audit teams.

**What are the main use cases?**
New-circular triage, policy/control gap assessment, remediation drafting and allocation, officer
sign-off with audit, grounded policy Q&A, DPDP data discovery, regulatory watch, policy checks,
executive/board oversight, and multi-entity tenant isolation.

**What business value does it create?**
Faster first pass, defensible decisions, consistency, audit readiness, controlled access, and an
honest division of labour between automation and the accountable officer. There are no invented ROI
numbers.

**Is it legal advice?**
No. It drafts evidence for a human. The officer decides, and the app records the decision.

**Why would a company pay for it?**
Because the workflow it replaces is manual, inconsistent, and hard to defend in an audit. The product
sells speed with proof, not autonomous legal judgement.

### Product and workflow

**What are the main screens?**
Landing, sign-in, overview, circulars, ingest, circular detail, findings, finding detail, policies,
policy detail, assistant, data discovery, watch, audit, change history, notifications, personal
settings, email settings, storage settings, members, and architecture. See
`02-PRODUCT-BUILT.md` for the route map.

**What happens from PDF upload to approval?**
Ingest → parse clauses → extract obligations → verify quotes → map to the register → compute gap,
severity, deadline, and redline → human review → audit + notification + (on approval, when assigned) queued email.

**What does an obligation contain?**
Action required, audience, obligation type, SLA/threshold, plain-language summary, exact quote, page,
and section.

**What does a finding contain?**
The obligation, source clause, mapped policy/control, gap status, severity, rationale, due date,
redline, confidence breakdown, task owner, review state, and history.

**Can the officer edit the severity or deadline?**
The shipped review form edits the **approved wording** and the review note. Severity and deadline are
rule-generated. A reviewer can approve, approve with edits to wording, or reject. Allocation assigns
task owners.

**What happens on rejection?**
A rejection requires a reason of at least 10 characters. The finding is marked REJECTED, the review
event and audit row are written, and an in-app notification is fanned out to other owners/admins. No remediation task is queued.

**Can a finding be reviewed twice?**
No. A second review returns 409. The review history remains.

**Does approval publish the policy?**
No. Approval records the decision and, when a task owner is assigned, queues the owner email. The policy register is not edited.

**How are task owners assigned?**
The finding carries a task owner/email/due date. Owners/admins can batch-allocate findings with
`least_loaded` or `round_robin`, capped at 100 per batch.

**Can an owner add a new member?**
No invitation flow is exposed in this build. The members page lists existing seeded members, lets an
owner/admin change a role, and lets them remove a member. The permission string for invitation exists,
but there is no invite route or UI.

**How does ingestion work?**
Owners/admins add a tracked source and ingest a URL, or upload a text-based PDF / paste text with
metadata. Fetches pass an allowlist and SSRF guard; duplicates are checksum-rejected; the original
source is kept.

**What sources are supported?**
PDFs and HTML pages from tracked regulator listings; manual ingestion is PDF or pasted text. Scanned
PDFs without a text layer are not OCR'd.

**How does the watch work?**
A scheduled or manual run fetches due tracked sources, discovers links, extracts text, segments
clauses, compares checksums, and records new documents or revisions.

**How does the DPDP scan work?**
It deterministically checks 12 seeded catalog fields for sensitivity, encryption, and recorded
consent, and assigns a risk level. It does not connect to a live customer database.

**How does Q&A history work?**
Each user has private, workspace-scoped threads. They can resume, rename, and delete them. Answers
store citations, mode, model, latency, and prompt version.

### AI and verification

**Where is AI used?**
Gemini for grounded policy Q&A and optional embeddings. A verified Gemini extraction module exists in
the codebase, but the live routes and the seed use deterministic extraction.

**Does an LLM decide the gap or severity?**
No. Mapping, gap, severity, deadline, redline, and confidence are deterministic rules.

**How is a citation verified?**
The quote must be an exact substring of the stored clause, at least 12 characters. Unverified quotes
are flagged and cannot masquerade as evidence.

**What happens if Gemini is unavailable?**
The assistant serves a deterministic extractive answer from retrieved passages and labels it. The app
does not fail the page.

**How is confidence calculated?**
40% citation verification + 35% mapping score + 25% rule certainty. The UI shows the components.

**What if the model returns a citation that is not in the passage?**
That citation is dropped. If no citations survive, the answer is a refusal, not an ungrounded answer.

**Did you use LangGraph or CrewAI?**
No. The build deliberately uses a modular monolith with deterministic stages and one grounded Q&A
path. A multi-agent graph would add failure modes without adding legal accountability.

**How many agents are there?**
Six logical model routes: assistant, extractor, verifier, summarizer, assigner, digest. They are
routing labels, not autonomous agents. Only the assistant makes a live model call in this build;
the rest are registered configuration paths. Gemini is the default provider.

**Why not let an LLM extract everything?**
Because the citation and the decision are the risky parts. Deterministic extraction and exact-quote
verification are reproducible and auditable. AI is used where its output can be verified.

### Security and tenancy

**How do you stop one tenant seeing another?**
Every workspace query filters by the signed-in workspace; tenant tables carry `workspaceId` directly,
and child rows inherit scope through their parent. A guessed ID returns 404. Two workspaces are
seeded to prove it.

**What roles exist?**
OWNER, ADMIN, MEMBER, VIEWER. See `02-PRODUCT-BUILT.md` for the full matrix.

**Can a viewer approve a finding?**
No. Viewers are read-only and cannot ask Q&A or run policy checks either.

**Can an admin promote themselves or someone to owner?**
No. Self-role-change is blocked, and an admin can only assign MEMBER/VIEWER. Only an owner can assign
any role, and the last owner cannot be removed.

**How are sessions protected?**
HMAC-SHA256-signed httpOnly cookie, SameSite=Lax, Secure in production, eight-hour expiry. Role
changes and removals bump the session version.

**What happens if email fails?**
The business write commits, the email remains queued in the outbox, and the worker retries with
bounded attempts. Email failure never rolls back the decision.

**Is the audit trail editable?**
The UI has no edit or delete. The app treats it as append-only. It is not a cryptographic ledger.

**What about scanned PDFs?**
No OCR. Pages without a readable text layer go to review; the app does not invent text.

### Evidence, deployment, and limits

**What is real vs seeded?**
Real: regulator PDFs, source URLs, database rows, tests. Seeded: internal policies, controls, people,
the second tenant, the DPDP catalog, and generated findings. See
`05-DEMO-DATA-AND-EVIDENCE.md`.

**How many PDFs and findings are seeded?**
Seven real PDFs. The latest verified seed produced 807 findings. The count is generated, so read the
screen after a fresh seed.

**How is it tested?**
541 unit tests, 21 e2e tests, coverage thresholds ≥95% per file, a production build, and a release
gate with a production dependency audit. Results are dated 2026-11-30.

**Is it deployed?**
The repo includes a Vercel + Supabase deployment path and local Docker. The release checklist records
deployed smoke as an owner action; verify any hosted URL before relying on it.

**Does it scale?**
The app is stateless, uses cursor pagination and workspace-first indexes, and has a documented Redis
path for shared rate limits. Throughput/load was not benchmarked.

**What is not built?**
Production SSO, the seven-role matrix/departments/overrides, a separate admin console, new-user
invites, scheduled assignment reminders, OCR, Jira/ServiceNow tickets, autonomous publishing, legal
advice, payments, and a live DPDP database connector.

**What is next?**
The documented design/roadmap items: production SSO, owner-editable permissions, invitation flow,
assignment reminders, OCR if a reliable text layer is available, live feed hardening, and optional
ticket integrations. These are not in this build and are not committed features.

## 3. Claims to avoid

| Do not say | Say instead |
| --- | --- |
| “The AI makes the legal decision.” | “A human officer decides; the app records the decision.” |
| “The app updates policies automatically.” | “Approval records a decision and, when a task owner is assigned, queues the owner email; the register is unchanged.” |
| “Production SSO is wired.” | “Demo personas are used; SSO is designed, not shipped.” |
| “Jira/ServiceNow integration.” | “In-app task plus email.” |
| “The DPDP scan reads our live database.” | “It scans a seeded 12-field catalog.” |
| “100% accuracy.” | “Exact-substring citation verification, with flagged exceptions.” |
| “Real customer traction/ROI.” | “Workflow value; no customer metrics claimed.” |
| “Multi-cloud deployed.” | “Reference IaC only; the demo runs on Vercel + Supabase/local Docker.” |
| “All seven roles are live.” | “Four roles are shipped; the seven-role matrix is design intent.” |
| “Every event sends email.” | “Key events use the outbox; every decision writes an audit row and notifies other owners/admins in-app.” |
