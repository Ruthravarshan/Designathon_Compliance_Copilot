# PolicyPulse — NotebookLM source pack

**What this folder is.** A self-contained, plain-English explanation of PolicyPulse: the business
problem, the people who use it, what was actually built, what was built beyond the original brief,
how it works, what is real versus demo data, and what is deliberately not built. The pack is a
synthesis of the repository's shipped build as of **2026-11-30**.

**How to use it with NotebookLM.** Create a notebook, upload every `.md` file in this folder as a
source, then ask questions in the chat. NotebookLM can also produce an audio overview or a study
guide from the same sources. The files are written to stand alone, so you can upload all of them or
only the ones you need.

**The one-sentence version.** PolicyPulse turns a real regulator PDF into a clause-cited compliance
gap, an editable policy redline, and a recorded human decision — and it never publishes a policy on
its own.

**The 60-second version.** Compliance teams in Indian financial services receive a constant stream of
circulars from RBI, SEBI, IRDAI, and obligations under the DPDP Act, 2023. Today they read long PDFs
by hand, search spreadsheets for the affected policy, guess at severity, write a corrected paragraph,
and chase owners by email. The expensive failure is not a missing search result; it is a decision
that cannot be defended. PolicyPulse ingests the real document, keeps the page and clause, extracts
atomic obligations, verifies every quote as an exact substring of the stored source, maps the
obligation to the internal policy or control register, computes the gap, severity, deadline, and a
word-level redline, and routes the result to an authorized officer. The officer approves, approves
with edits, or rejects with a written reason. Every decision is timestamped, fanned out as an
in-app notification to other owners/admins, and written to an append-only audit trail. The app also
includes grounded policy Q&A, a DPDP data-discovery scan, a regulatory watch, notifications, team
management, task allocation, email, storage integrations, and a five-minute explainer.

## Document map

| File | What it answers |
| --- | --- |
| `00-START-HERE.md` | What this pack is, how to load it, suggested questions, ground rules. |
| `01-BUSINESS-USE-CASE.md` | The real problem, target users, jobs to be done, use cases, business value, boundaries. |
| `02-PRODUCT-BUILT.md` | Exactly what the shipped product does, screen by screen and workflow by workflow. |
| `03-BUILT-ADDITIONALLY.md` | Brief requirement mapping, extra capabilities beyond the brief, stack deviations, shipped vs designed vs out. |
| `04-HOW-IT-WORKS-ARCHITECTURE.md` | Deterministic engine, where AI is allowed, data model, RBAC, security, operations. |
| `05-DEMO-DATA-AND-EVIDENCE.md` | Seeded workspaces, personas, real PDFs, what is real vs seeded, test evidence, demo flow. |
| `06-GLOSSARY-AND-FAQ.md` | Terms and short answers to the questions people ask most. |
| `07-SOURCE-MAP.md` | Where each claim comes from in the repository, if you want to verify or go deeper. |

## Ground rules for answers

Ask NotebookLM to follow these rules; they prevent the most common misunderstandings.

1. **Use the status vocabulary.**
   - **Shipped** means present in this checkout and exercised by the team.
   - **Designed, not shipped** means written down as v2 intent but not wired into this build.
   - **Out of scope** means deliberately excluded.
   - **Seeded demo** means created by the seed for the demo workspace.
   - **Real** means a real regulator document, real source URL, real database row, or real measured
     result — not a mock.
2. **Do not invent business numbers.** There are no customer counts, revenue figures, time savings,
   cost savings, or accuracy percentages in this build. If asked for ROI, explain the workflow value
   qualitatively.
3. **Counts are generated.** The latest verified seed produced **7 real regulator PDFs and 807
   findings**. The finding count depends on the PDF text and the seeded policy/control register, so a
   fresh seed can differ. The app computes the number; read the screen rather than a remembered
   number.
4. **The sign-in is demo identity, not production SSO.** Users are seeded personas and the session is
   an HMAC-signed cookie. Google/Microsoft SSO is designed in an ADR but not wired. Gmail OAuth, which
   is a separate email integration, is wired but needs operator credentials.
5. **"Additional" means beyond the original brief.** The brief's minimum scope and bonus scope are
   mapped in `03-BUILT-ADDITIONALLY.md`. Extra capabilities are listed separately from required ones.
6. **The policy register is never edited by the app.** An approval records a decision and, when a
   task owner is assigned, queues a remediation email. It does not rewrite the policy. That boundary
   is a product promise, not a missing feature.
7. **When sources disagree, prefer the latest build log (2026-11-30) or the live screen.** Earlier
   documents may mention two PDFs or 672 findings; those are earlier snapshots. The latest verified
   seed is seven PDFs and 807 findings.

## Suggested questions for NotebookLM

**Business and use case**

- What business problem does PolicyPulse solve, and why is it expensive for a regulated company?
- Who are the users, and what does each role actually do?
- Walk me through the IRDAI six-hour incident-reporting example from start to finish.
- What is the difference between an obligation, a finding, a gap, a severity, and a redline?
- What business value does the product create without inventing ROI numbers?
- What does PolicyPulse deliberately not do?

**What was built**

- What are the main screens, and what does each one show?
- What happens from the moment a PDF is uploaded to the moment an officer approves a finding?
- Which parts are deterministic, and where is AI used?
- What is included beyond the original hackathon brief?
- What is shipped, what is designed but not shipped, and what is out of scope?
- Can an owner add a new member, or only change existing roles?

**Trust, AI, and security**

- How is a citation verified, and what happens if the quote does not match?
- How is the confidence score calculated?
- What happens if Gemini is unavailable or returns an unsupported answer?
- How does the app prevent one tenant from seeing another tenant's data?
- How does the app stop an LLM or a user from publishing a policy automatically?
- What is stored in the audit trail, and is it editable?

**Demo and evidence**

- What data is real, what is seeded, and what is only demo data?
- What are the seeded personas and workspaces?
- What tests and release checks exist, and what do they prove?
- What is not evidenced, and what are the known waivers?
- What is the five-minute demo flow?

## Fast orientation

| Question | Short answer |
| --- | --- |
| Product name | PolicyPulse |
| Category | Regulatory change and compliance (RegTech / GRC) workspace |
| Domain | Indian financial regulation: RBI, SEBI, IRDAI, DPDP Act 2023 |
| Core promise | Cited gaps, editable redlines, recorded human decisions |
| Build status | Shipped build in this checkout, dated 2026-11-30 |
| Stack | Next.js 15, React 19, TypeScript, PostgreSQL 16, Prisma 6, Tailwind 4, Zod |
| Deployment path | Vercel app + Supabase Postgres; Docker Compose for local development |
| Roles | OWNER, ADMIN, MEMBER, VIEWER |
| Demo data | 2 workspaces, 6 personas, 7 real regulator PDFs, 5 policies, 4 controls, 12 data fields |
| Latest verified seed | 7 documents and 807 findings (count generated at seed time) |
| Automated checks | 541 unit tests, 21 end-to-end tests, 99.88% statement coverage, release gate READY |
| AI policy | Deterministic extraction/gap logic; Gemini only for grounded answers and optional embeddings; every quote verified; human decides |
| Not built | Production SSO, seven-role matrix, OCR, Jira/ServiceNow, autonomous publishing, legal advice |
