import { describe, expect, it } from "vitest";
import {
  DEFAULT_THREAD_TITLE,
  MAX_MESSAGES_PER_THREAD,
  MAX_STORED_CITATIONS,
  MAX_THREADS_PER_USER,
  THREAD_TITLE_MAX_LENGTH,
  deriveThreadTitle,
  parseStoredAnswer,
  threadTitleSchema,
  toCitationList,
} from "./thread";

const citation = {
  id: "clause-1",
  label: "RBI · Master Direction · Clause 4",
  quote: "Incidents are reported within six hours.",
  kind: "clause" as const,
  documentId: "doc-1",
  pageNumber: 12,
  webUrl: "https://example.test/circular",
  pdfUrl: "/api/documents/doc-1/pdf",
  workspaceUrl: "/app/circulars/doc-1",
};

describe("assistant thread helpers", () => {
  it("keeps the documented thread limits", () => {
    expect(MAX_THREADS_PER_USER).toBe(50);
    expect(MAX_MESSAGES_PER_THREAD).toBe(200);
    expect(THREAD_TITLE_MAX_LENGTH).toBe(60);
  });

  describe("deriveThreadTitle", () => {
    it("trims and collapses whitespace", () => {
      expect(deriveThreadTitle("   How fast\n must we  report an incident?  ")).toBe(
        "How fast must we report an incident?",
      );
    });

    it("falls back to a stable title for an empty question", () => {
      expect(deriveThreadTitle("   \n\t ")).toBe(DEFAULT_THREAD_TITLE);
    });

    it("keeps a question that fits exactly", () => {
      const question = "a".repeat(THREAD_TITLE_MAX_LENGTH);
      expect(deriveThreadTitle(question)).toBe(question);
      expect(deriveThreadTitle(question)).toHaveLength(THREAD_TITLE_MAX_LENGTH);
    });

    it("truncates long questions with a single-character ellipsis inside the limit", () => {
      const title = deriveThreadTitle("word ".repeat(40));
      expect(title).toHaveLength(THREAD_TITLE_MAX_LENGTH);
      expect(title.endsWith("…")).toBe(true);
      expect(title.endsWith(" …")).toBe(false);
    });
  });

  describe("threadTitleSchema", () => {
    it("accepts a bounded title", () => {
      expect(threadTitleSchema.parse("  Incident reporting  ")).toBe("Incident reporting");
    });

    it("rejects blank and over-long titles", () => {
      expect(threadTitleSchema.safeParse("   ").success).toBe(false);
      expect(threadTitleSchema.safeParse("x".repeat(THREAD_TITLE_MAX_LENGTH + 1)).success).toBe(
        false,
      );
    });
  });

  describe("toCitationList", () => {
    it("reads citations from an answer object", () => {
      const citations = toCitationList({ answer: "Quoted", citations: [citation] });
      expect(citations).toHaveLength(1);
      expect(citations[0]).toMatchObject({ id: "clause-1", pageNumber: 12 });
    });

    it("accepts a bare citation array", () => {
      expect(toCitationList([citation])).toHaveLength(1);
    });

    it("drops malformed entries instead of throwing", () => {
      const citations = toCitationList({
        citations: [
          citation,
          { id: "missing-label", quote: "x" },
          { ...citation, id: "bad-kind", kind: "ledger" },
          { ...citation, id: "bad-page", pageNumber: -4 },
          null,
          "not a citation",
        ],
      });
      expect(citations.map((entry) => entry.id)).toEqual(["clause-1"]);
    });

    it("returns an empty list for unusable payloads", () => {
      expect(toCitationList(null)).toEqual([]);
      expect(toCitationList({ citations: "nope" })).toEqual([]);
      expect(toCitationList("raw string")).toEqual([]);
    });

    it("caps stored citations", () => {
      const many = Array.from({ length: MAX_STORED_CITATIONS + 3 }, (_, index) => ({
        ...citation,
        id: `clause-${index}`,
      }));
      expect(toCitationList(many)).toHaveLength(MAX_STORED_CITATIONS);
    });
  });

  describe("parseStoredAnswer", () => {
    it("parses a stored grounded answer", () => {
      const parsed = parseStoredAnswer({
        answer: "Report within six hours.",
        citations: [citation],
        confidence: 0.86,
        matched: true,
        mode: "grounded",
        model: "gemini-2.0-flash",
        latencyMs: 412,
      });

      expect(parsed).not.toBeNull();
      expect(parsed?.citations).toHaveLength(1);
      expect(parsed?.mode).toBe("grounded");
      expect(parsed?.latencyMs).toBe(412);
    });

    it("defaults citations when the stored answer omits them", () => {
      const parsed = parseStoredAnswer({
        answer: "No match.",
        confidence: 0,
        matched: false,
      });
      expect(parsed?.citations).toEqual([]);
    });

    it("drops unknown fields and rejects out-of-range confidence", () => {
      const parsed = parseStoredAnswer({
        answer: "Quoted",
        confidence: 1.4,
        matched: true,
        extra: "ignored",
      });
      expect(parsed).toBeNull();
    });

    it("rejects values that are not answers", () => {
      expect(parseStoredAnswer(null)).toBeNull();
      expect(parseStoredAnswer("plain text")).toBeNull();
      expect(parseStoredAnswer({ answer: "Missing flags" })).toBeNull();
    });
  });
});
