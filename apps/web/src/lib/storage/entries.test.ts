import { describe, expect, it } from "vitest";
import { classifyStorageEntry, summarizeStorageEntries, type StorageEntryLike } from "./entries";

describe("classifyStorageEntry", () => {
  it("treats a .pdf extension as an importable circular (case-insensitive)", () => {
    expect(classifyStorageEntry({ name: "RBI-Circular.PDF" })).toEqual({
      importable: true,
      kind: "pdf",
    });
  });

  it("treats an application/pdf content type as importable even without an extension", () => {
    expect(
      classifyStorageEntry({
        name: "downloaded-item",
        contentType: "Application/PDF; charset=binary",
      }),
    ).toEqual({ importable: true, kind: "pdf" });
  });

  it("classifies office and text documents as policy docs", () => {
    expect(classifyStorageEntry({ name: "InfoSec-Policy.docx" }).kind).toBe("doc");
    expect(classifyStorageEntry({ name: "risk-register.XLSX" }).kind).toBe("doc");
    expect(classifyStorageEntry({ name: "notes.txt" }).kind).toBe("doc");
    expect(
      classifyStorageEntry({
        name: "board-notes",
        contentType: "application/vnd.google-apps.document",
      }).kind,
    ).toBe("doc");
    expect(
      classifyStorageEntry({ name: "guidance", contentType: "text/plain; charset=utf-8" }).kind,
    ).toBe("doc");
  });

  it("classifies non-document files as other", () => {
    expect(classifyStorageEntry({ name: "screenshot.png" }).kind).toBe("other");
    expect(classifyStorageEntry({ name: "archive.zip" }).kind).toBe("other");
    expect(classifyStorageEntry({ name: "no-extension" }).kind).toBe("other");
  });

  it("never marks a non-PDF as importable and explains why", () => {
    const doc = classifyStorageEntry({ name: "policy.docx" });
    expect(doc.importable).toBe(false);
    expect(doc.reason).toMatch(/Only PDF circulars/);

    const other = classifyStorageEntry({ name: "diagram.vsdx" });
    expect(other.importable).toBe(false);
    expect(other.reason).toMatch(/not a PDF/);
  });

  it("never imports folders", () => {
    expect(classifyStorageEntry({ name: "Policies", kind: "folder" })).toEqual({
      importable: false,
      kind: "other",
      reason: "Folders can be opened to browse their contents, not imported.",
    });
  });

  it("prefers PDF when the content type and extension disagree", () => {
    expect(classifyStorageEntry({ name: "circular.docx", contentType: "application/pdf" })).toEqual(
      { importable: true, kind: "pdf" },
    );
  });
});

describe("summarizeStorageEntries", () => {
  const entries: StorageEntryLike[] = [
    { name: "RBI-2026-07.pdf" },
    {
      name: "Information Security Policy.docx",
      contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    },
    { name: "Risk Register.xlsx" },
    { name: "Screenshot.png" },
    { name: "Policies", kind: "folder" },
  ];

  it("counts pdfs, docs, folders, and other files", () => {
    expect(summarizeStorageEntries(entries)).toEqual({
      total: 5,
      pdfs: 1,
      docs: 2,
      folders: 1,
      other: 1,
    });
  });

  it("explains a folder with documents but no PDF circulars", () => {
    const summary = summarizeStorageEntries(entries.slice(1));
    expect(summary.pdfs).toBe(0);
    expect(summary.emptyMessage).toBe(
      "This folder has 3 documents but no PDF circulars. Import a circular by URL or upload a PDF from the circular ingest page; internal policies are managed under Policies.",
    );
  });

  it("uses the singular noun for a single document", () => {
    expect(summarizeStorageEntries([{ name: "policy.docx" }]).emptyMessage).toContain(
      "has 1 document but no PDF circulars",
    );
  });

  it("omits the message when a PDF is present or the folder is empty", () => {
    expect(summarizeStorageEntries([{ name: "circular.pdf" }]).emptyMessage).toBeUndefined();
    expect(summarizeStorageEntries([])).toEqual({
      total: 0,
      pdfs: 0,
      docs: 0,
      folders: 0,
      other: 0,
    });
  });

  it("is deterministic for the same input", () => {
    expect(summarizeStorageEntries(entries)).toEqual(summarizeStorageEntries(entries));
  });
});
