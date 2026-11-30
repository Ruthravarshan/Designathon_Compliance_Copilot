import type { FindingDraft } from "./types";

/**
 * An untyped obligation is a clause the rule set could not classify. It is kept
 * out of the review workbench: a reviewer cannot compare it with a control, so
 * surfacing it as a gap would be noise rather than a finding.
 */
export function isReviewableFinding(draft: FindingDraft): boolean {
  return draft.obligation.type !== "OTHER";
}

/**
 * Identity of the underlying duty, independent of the clause that restated it.
 * Circulars repeat the same duty across pages and schedules; the first
 * occurrence is kept and later restatements are dropped at ingestion.
 */
export function findingSignature(draft: FindingDraft): string {
  return [
    draft.obligation.type,
    draft.obligation.requirement.kind,
    JSON.stringify(draft.obligation.requirement),
  ].join("|");
}
