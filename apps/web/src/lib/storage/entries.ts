/**
 * Pure, dependency-free helpers that describe a storage folder listing honestly.
 *
 * A connected SharePoint library can hold internal policies and other office files,
 * but PolicyPulse only ingests PDF circulars. These helpers classify every entry so
 * the API and the browser can label what is importable instead of assuming PDF.
 */

export type StorageEntryFileKind = "pdf" | "doc" | "other";

/** Minimal shape shared by server listings and browser responses. */
export interface StorageEntryLike {
  name: string;
  contentType?: string | null;
  kind?: "file" | "folder" | null;
}

export interface StorageEntryClassification {
  importable: boolean;
  kind: StorageEntryFileKind;
  reason?: string;
}

export interface StorageEntrySummary {
  total: number;
  pdfs: number;
  docs: number;
  folders: number;
  other: number;
  /** Present only when a folder has files but none of them are PDFs. */
  emptyMessage?: string;
}

const PDF_MIME = "application/pdf";

const PDF_EXTENSIONS = new Set(["pdf"]);

/** Office/text formats that are plausibly internal policies rather than circulars. */
const DOC_EXTENSIONS = new Set([
  "doc",
  "docm",
  "docx",
  "dot",
  "dotx",
  "odt",
  "rtf",
  "txt",
  "md",
  "markdown",
  "xls",
  "xlsb",
  "xlsm",
  "xlsx",
  "csv",
  "tsv",
  "ods",
  "ppt",
  "pptm",
  "pptx",
  "pps",
  "ppsx",
  "odp",
]);

const DOC_MIMES = new Set([
  "application/msword",
  "application/rtf",
  "application/vnd.google-apps.document",
  "application/vnd.google-apps.presentation",
  "application/vnd.google-apps.spreadsheet",
  "application/vnd.ms-excel",
  "application/vnd.ms-powerpoint",
  "application/vnd.oasis.opendocument.presentation",
  "application/vnd.oasis.opendocument.spreadsheet",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/csv",
  "text/markdown",
  "text/plain",
  "text/rtf",
]);

const DOC_REASON =
  "Only PDF circulars can be imported. This looks like an internal policy or office document.";
const OTHER_REASON = "Only PDF circulars can be imported. This file is not a PDF.";
const FOLDER_REASON = "Folders can be opened to browse their contents, not imported.";

function normalizeContentType(contentType: string | null | undefined): string {
  return (contentType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  if (dot < 0 || dot === name.length - 1) {
    return "";
  }
  return name
    .slice(dot + 1)
    .trim()
    .toLowerCase();
}

function isDocContentType(contentType: string): boolean {
  return contentType.startsWith("text/") || DOC_MIMES.has(contentType);
}

/**
 * Classifies one listing entry by content type and filename extension (case-insensitive).
 * Folders are never importable. PDF (by MIME or extension) wins over other signals.
 */
export function classifyStorageEntry(entry: StorageEntryLike): StorageEntryClassification {
  if (entry.kind === "folder") {
    return { importable: false, kind: "other", reason: FOLDER_REASON };
  }

  const contentType = normalizeContentType(entry.contentType);
  const extension = extensionOf(entry.name);

  if (contentType === PDF_MIME || PDF_EXTENSIONS.has(extension)) {
    return { importable: true, kind: "pdf" };
  }
  if (isDocContentType(contentType) || DOC_EXTENSIONS.has(extension)) {
    return { importable: false, kind: "doc", reason: DOC_REASON };
  }
  return { importable: false, kind: "other", reason: OTHER_REASON };
}

function emptyMessageFor(fileCount: number): string {
  const noun = fileCount === 1 ? "document" : "documents";
  return `This folder has ${fileCount} ${noun} but no PDF circulars. Import a circular by URL or upload a PDF from the circular ingest page; internal policies are managed under Policies.`;
}

/**
 * Counts a listing by kind. Folders are counted separately and never as importable.
 * `emptyMessage` is set only when the folder contains files but no PDF circulars.
 */
export function summarizeStorageEntries(
  entries: ReadonlyArray<StorageEntryLike>,
): StorageEntrySummary {
  let pdfs = 0;
  let docs = 0;
  let folders = 0;
  let other = 0;

  for (const entry of entries) {
    if (entry.kind === "folder") {
      folders += 1;
      continue;
    }
    const classification = classifyStorageEntry(entry);
    if (classification.kind === "pdf") {
      pdfs += 1;
    } else if (classification.kind === "doc") {
      docs += 1;
    } else {
      other += 1;
    }
  }

  const total = pdfs + docs + folders + other;
  const fileCount = pdfs + docs + other;

  return {
    total,
    pdfs,
    docs,
    folders,
    other,
    ...(pdfs === 0 && fileCount > 0 ? { emptyMessage: emptyMessageFor(fileCount) } : {}),
  };
}
