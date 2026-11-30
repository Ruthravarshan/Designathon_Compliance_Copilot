# 01 — Business problem and use case

## 1. Executive summary

PolicyPulse is a compliance workspace for companies that must follow Indian financial and data
protection regulation. It turns a regulator document into:

1. a set of atomic obligations, each tied to the exact clause, page, and source;
2. a comparison against the company's own policies and controls;
3. a gap with a status, a severity, a deadline, a rationale, and a drafted policy redline;
4. a human review decision — approve, approve with edits, or reject with a reason;
5. a durable proof trail: review event, audit row, notification fan-out, and — on approval with an assigned task owner — a queued email.

The product is built around one idea: **the dangerous failure in compliance is not a missing document
search; it is a decision you cannot defend.** A paraphrase with no clause, a severity with no
rationale, and a review with no audit trail are worse than no automation at all. PolicyPulse
automates the reading and matching, but keeps the proof and the human decision at the centre.

**Tagline used in the build:** “Regulatory change, reviewed and on record.” The demo also uses
“Regulatory change, with receipts.”

## 2. The regulatory context

Regulated companies in India deal with a continuous flow of:

- **RBI** master directions, notifications, and amendments for banks, NBFCs, payment companies, and
  other regulated entities;
- **SEBI** circulars and frameworks for securities market intermediaries, exchanges, clearing
  corporations, depositories, mutual funds, and related entities;
- **IRDAI** guidelines and circulars for insurers, reinsurers, intermediaries, and insurance
  distribution;
- **DPDP Act, 2023** obligations for personal-data handling, consent, retention, breach handling,
  and grievance redressal;
- other sector regulators and standards such as CERT-In directions.

The text is long, cross-referenced, amended over time, and written in legal language. The people who
must act on it are not only lawyers; they are compliance officers, CISOs, control owners, HR policy
owners, product managers, and engineers.

## 3. The problem told as a story

A compliance officer at an insurer receives a new IRDAI cyber-security circular. Today the work looks
like this:

1. Read the whole PDF and find every sentence that imposes a duty (“shall”, “must”, “is required
   to”).
2. Decide which internal policy, control, or system each sentence touches.
3. Judge whether the internal policy is stricter, equal, weaker, or silent.
4. Decide a severity and a deadline.
5. Write a corrected policy paragraph.
6. Email the owner and chase them.
7. When an auditor asks “why did you decide this?”, reconstruct the reasoning from memory, email, and
   a spreadsheet.

The work is done in Word, email, and people's heads. The bottleneck is not reading speed alone; it is
the lack of a durable link between **the rule**, **the internal state**, **the decision**, and **the
owner action**.

### The failure that matters

A company can survive a slow first pass. It struggles to survive a decision it cannot explain:

- a quote that sounds right but is not in the source;
- a “CRITICAL” severity with no stated rule;
- a review that cannot show who approved it, when, or why;
- a remediation task with no owner or deadline;
- two business units applying the same circular differently.

That is the gap PolicyPulse is designed to close.

## 4. Who the product is for

### Organisation types

- insurers and reinsurers;
- banks, NBFCs, and payment companies;
- securities market intermediaries, asset managers, and brokerages;
- fintechs and regulated service providers;
- any group with multiple regulated entities or business units that need isolated workspaces;
- compliance, risk, and governance teams that must prepare for internal or regulatory audit.

### Teams and roles

| User | What they care about | What they do in PolicyPulse |
| --- | --- | --- |
| Head of Compliance / CCO | Accountable sign-off, defensible decisions, audit readiness | Owns the workspace, reviews findings, approves/rejects, reads audit and change history, configures settings. |
| CISO / security leader | Cyber and resilience obligations, control owners, remediation | Reviews security findings, assigns tasks, checks policies and controls, tracks overdue work. |
| Compliance analyst | Preparing the evidence pack, answering business questions | Reads circulars and findings, asks grounded policy Q&A, runs a policy check, prepares material for the officer. |
| HR policy owner | Employment-data and grievance obligations | Owns a policy such as employee privacy and can run a manual compliance check on it. |
| Board / audit committee member | Independent oversight without editing | Read-only access to circulars, findings, policies, and watch status. |
| Second entity / tenant lead | Separation between companies or business units | Works in an isolated workspace and cannot see the first tenant's data. |

## 5. Jobs to be done

1. **“When a new circular arrives, tell me every obligation that affects us, with the exact clause.”**
2. **“Tell me which internal policy or control is affected, and how confident the match is.”**
3. **“Tell me whether we are missing, partial, or compliant, and why.”**
4. **“Draft the policy change and the owner task so I can review, not start from a blank page.”**
5. **“Record my decision so an auditor can replay it later.”**
6. **“Answer my team's policy question from our approved sources, and refuse when the sources do not
   cover it.”**
7. **“Show me where personal data is exposed without encryption or consent.”**
8. **“Watch the regulators for changes so we do not learn about them from an auditor.”**

## 6. Core use cases

| # | Trigger | Main user | What PolicyPulse does | Business outcome |
| --- | --- | --- | --- | --- |
| 1 | A new regulator circular is published | Compliance owner / analyst | Ingests the PDF or URL, extracts clauses and obligations, verifies quotes, maps to the register, creates findings. | A cited first pass exists instead of a blank page. |
| 2 | A quarterly policy review is due | Compliance officer | Opens the policy, sees mapped findings, runs a manual check, records the result. | The review has evidence and a timestamp. |
| 3 | A critical gap is found | CISO / control owner | Reviews severity, rationale, redline, and owner task; approves or edits. | The fix has an owner, a deadline, and a decision record. |
| 4 | The team must update many findings at once | Compliance manager | Batch-allocates remediation tasks with a deterministic fairness rule. | Work is distributed without spreadsheet chasing. |
| 5 | An internal or regulatory audit is scheduled | Auditor / board member, with an owner/admin for export | Reads circulars, findings, and policies; an owner/admin shows the audit trail and exports the evidence CSV. | The evidence pack already exists; the auditor's access stays read-only. |
| 6 | An employee asks “can we store Aadhaar/PAN here?” | Analyst / employee-facing team | Grounded Q&A answers only from the register and stored clauses, with citations; refuses when unsupported. | Fewer unsupported answers and clearer escalation. |
| 7 | The privacy team needs a DPDP view | Compliance / privacy | Runs a deterministic scan over a catalog of fields for sensitivity, encryption, and consent. | A ranked list of personal-data risks instead of a manual inventory. |
| 8 | A regulator page changes | Compliance owner | Runs the watch, detects new documents or revisions, ingests and creates findings. | The team learns about change from its own system. |
| 9 | An HR policy needs a point-in-time check | HR policy owner | Runs a check on the policy and sees the mapped obligations and result. | Policy owners can prove their own area is covered. |
| 10 | A group has two regulated entities | Group compliance lead | Uses isolated workspaces with separate data, roles, and audit. | One platform, no cross-entity leakage. |

### The IRDAI six-hour example

This is the canonical demo story:

1. The corpus contains the real IRDAI Information and Cyber Security Guidelines, 2023.
2. The seeded internal policy `POL-SEC-02` says cyber incidents are reported to IRDAI and CERT-In
   **within 72 hours**.
3. The IRDAI material requires a much shorter incident-reporting window (the demo uses the six-hour
   example).
4. The deterministic gap rule compares the two numbers and produces a **CRITICAL** finding with a
   rationale: the internal SLA is slower than the regulator's.
5. The app drafts a redline that changes 72 hours to the regulator-compliant wording.
6. The finding shows the exact quote, page, section, source URL, mapped policy, confidence breakdown,
   and task owner.
7. The compliance officer approves. The app records the review event and audit row, sends an in-app
   notification, and queues a remediation email to the owner.
8. The policy register is **not** rewritten. The decision is recorded; a human still owns the change.

## 7. Business value

Do not invent ROI numbers. The value is workflow value:

- **Faster first pass.** The system reads and matches; the officer spends time deciding, not searching.
- **Defensible decisions.** Every severity, quote, and redline has a visible reason and a source.
- **Consistency.** The same rule produces the same severity every time, instead of depending on who
  read the circular.
- **Audit readiness.** The decision history is already written when the auditor asks.
- **Controlled access.** Owners and admins decide, analysts prepare, auditors observe, and every
  read or mutation is scoped by server-enforced role and workspace.
- **Honesty.** The product does not pretend a model made a legal decision. It gives the officer
  evidence and records the call.
- **Coverage beyond one document.** The same workspace covers ingestion, policy checks, Q&A, DPDP
  discovery, watch, notifications, and team management.

## 8. How success is measured

The original brief proposed three governance metrics. They are useful because they are about proof,
not model hype.

| Measure | Meaning | How the build approaches it |
| --- | --- | --- |
| Citation fidelity | The share of obligations whose quote is a character-for-character substring of the stored source. | Quotes must verify as an exact substring (minimum 12 characters); unverified quotes are flagged and cannot masquerade as evidence. |
| Confidence calibration | A published weighted score, not a model's opinion. | 40% citation verification + 35% mapping score + 25% rule certainty, shown with components. |
| Zero autonomous publish | No policy update or external ticket is committed before human approval. | The app has no endpoint that edits the policy register; approval records a decision and, when a task owner is assigned, queues the owner email. |

Product-level indicators that can be observed in the app:

- number of pending findings, by severity and deadline;
- number of overdue findings;
- workspace posture score;
- circular coverage (documents and citable clauses);
- DPDP critical/high fields and unconsented fields;
- review decisions and audit rows;
- watch runs and detected revisions;
- notification unread count;
- Q&A answers with citations versus refusals.

## 9. What the product deliberately does not do

These boundaries are part of the business design:

- **It is not legal advice.** It drafts evidence for a human. The officer decides.
- **It does not publish policy changes.** Approval records a decision; it does not rewrite the policy
  register.
- **It does not create Jira or ServiceNow tickets.** Remediation is an in-app task plus email.
- **It does not OCR scanned PDFs.** Pages without a text layer are sent to review, not guessed.
- **It does not run an always-on agent fleet.** Ingestion runs with the request; email, watch, and
  storage maintenance run through cron routes.
- **It does not connect to a live customer database for the DPDP scan.** The scan runs over a seeded
  catalog of 12 fields.
- **It does not ship production SSO.** The judged path is a clearly labelled demo persona sign-in.
- **It does not claim customer traction, savings, or accuracy percentages.** There are none in this
  build.

## 10. Why this approach

The brief asked for an “agentic” system. The build makes a deliberate trade:

- **Deterministic where correctness matters.** Parsing, obligation extraction, mapping, gap rules,
  redlines, and confidence are rule-based, reproducible, and offline. They do not depend on a model
  call.
- **AI where it adds language fluency.** Gemini can answer policy questions over retrieved passages
  and can draft answers; every citation is verified, and a deterministic retrieval answer is the
  fallback.
- **Human where accountability matters.** An authorized officer approves, edits, or rejects. The app
  records who, when, and why.

This is not a weaker version of an autonomous agent; it is a deliberately safer product for a domain
where an unsupported sentence can become a regulatory finding.

## 11. The use case in one paragraph

A regulated company needs to turn a new circular into a defensible, owned action plan. PolicyPulse
ingests the real source, extracts the obligations with page and clause, verifies every quote, maps
each obligation to the internal register, computes the gap and severity, drafts the redline, and asks
an authorized human to decide. The decision, the reason, and the notification are recorded; on approval with an assigned task owner, the email is queued too.
The company gets speed without giving up proof, and the officer gets leverage without losing
accountability.
