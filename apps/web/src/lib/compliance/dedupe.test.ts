import { describe, expect, it } from "vitest";
import { findingSignature, isReviewableFinding } from "./dedupe";
import { analyzeClause } from "./pipeline";
import type { FindingDraft, SourceClause } from "./types";

const now = new Date("2026-11-10T09:00:00.000Z");

function drafts(text: string, clauseOrder = 1): FindingDraft[] {
  const clause: SourceClause = { sectionLabel: "Section 4, Page 9", pageNumber: 9, text };
  return analyzeClause({
    document: { key: "test", regulator: "IRDAI", reference: "IRDAI/TEST" },
    clause,
    clauseOrder,
    policies: [],
    controls: [],
    now,
  });
}

describe("reviewable findings", () => {
  it("drops untyped clauses from the workbench", () => {
    const [other] = drafts(
      "Every intermediary shall preserve the configuration of its network for inspection by the regulator at all times without exception.",
    );
    expect(other?.obligation.type).toBe("OTHER");
    expect(isReviewableFinding(other!)).toBe(false);
  });

  it("keeps a typed obligation even when it needs manual review", () => {
    const [manual] = drafts("Critical systems shall undergo a vulnerability assessment.");
    expect(manual?.obligation.type).toBe("SECURITY_TESTING");
    expect(isReviewableFinding(manual!)).toBe(true);
  });
});

describe("finding signatures", () => {
  it("treats a restated duty in another clause as the same finding", () => {
    const text =
      "Critical and cyber security incidents shall be reported to the IRDAI within six hours of detection.";
    const [first] = drafts(text, 1);
    const [second] = drafts(text, 48);

    expect(findingSignature(first!)).toBe(findingSignature(second!));
  });

  it("keeps a different numeric duty as its own finding", () => {
    const [sixHours] = drafts(
      "Critical and cyber security incidents shall be reported to the IRDAI within six hours of detection.",
    );
    const [twentyFourHours] = drafts(
      "Critical and cyber security incidents shall be reported to the IRDAI within twenty four hours of detection.",
    );

    expect(findingSignature(sixHours!)).not.toBe(findingSignature(twentyFourHours!));
  });
});
