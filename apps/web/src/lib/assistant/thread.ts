import { z } from "zod";
import type { QaCitation } from "@/lib/compliance/qa";

/**
 * Retention limits for workspace/user-scoped chat history. The server prunes
 * the oldest thread that has no messages before refusing a new one, and it
 * refuses to append past the message cap so a single thread stays bounded.
 */
export const MAX_THREADS_PER_USER = 50;
export const MAX_MESSAGES_PER_THREAD = 200;
export const THREAD_TITLE_MAX_LENGTH = 60;
export const MAX_STORED_CITATIONS = 10;
export const DEFAULT_THREAD_TITLE = "New chat";

export const threadTitleSchema = z
  .string()
  .trim()
  .min(1, "Give the chat a short title.")
  .max(THREAD_TITLE_MAX_LENGTH, `Keep the title to ${THREAD_TITLE_MAX_LENGTH} characters.`);

const citationSchema = z.object({
  id: z.string().min(1).max(200),
  label: z.string().min(1).max(500),
  quote: z.string().min(1).max(2_000),
  kind: z.enum(["policy", "control", "clause"]).optional(),
  documentId: z.string().min(1).max(200).optional(),
  pageNumber: z.number().int().nonnegative().optional(),
  webUrl: z.string().max(2_000).optional(),
  pdfUrl: z.string().max(2_000).optional(),
  workspaceUrl: z.string().max(2_000).optional(),
});

/** Shape persisted in AssistantMessage.answer. Unknown legacy keys are dropped. */
export const storedAnswerSchema = z.object({
  answer: z.string().max(20_000),
  citations: z.array(citationSchema).max(MAX_STORED_CITATIONS).default([]),
  confidence: z.number().min(0).max(1),
  matched: z.boolean(),
  mode: z.enum(["grounded", "retrieval"]).optional(),
  model: z.string().max(200).optional(),
  latencyMs: z.number().int().nonnegative().optional(),
});

export type StoredAnswer = z.infer<typeof storedAnswerSchema>;

export interface ThreadSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messageCount: number;
  preview: string | null;
}

export interface ThreadMessage {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  answer: StoredAnswer | null;
  citations: QaCitation[];
  confidence: number | null;
  matched: boolean | null;
  mode: string | null;
  model: string | null;
  latencyMs: number | null;
  promptVersion: string | null;
  createdAt: string;
}

export interface ThreadDetail {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ThreadMessage[];
}

/** One-line, bounded title derived from the first question in a thread. */
export function deriveThreadTitle(question: string): string {
  const collapsed = question.replace(/\s+/g, " ").trim();
  if (collapsed.length === 0) {
    return DEFAULT_THREAD_TITLE;
  }
  if (collapsed.length <= THREAD_TITLE_MAX_LENGTH) {
    return collapsed;
  }
  return `${collapsed.slice(0, THREAD_TITLE_MAX_LENGTH - 1).trimEnd()}…`;
}

/**
 * Reads citations out of a stored answer without trusting its shape. Accepts
 * either a bare citation array or an answer object carrying `citations`.
 */
export function toCitationList(value: unknown): QaCitation[] {
  const candidate = Array.isArray(value)
    ? value
    : typeof value === "object" && value !== null && "citations" in value
      ? (value as { citations?: unknown }).citations
      : undefined;

  if (!Array.isArray(candidate)) {
    return [];
  }

  const citations: QaCitation[] = [];
  for (const entry of candidate.slice(0, MAX_STORED_CITATIONS)) {
    const parsed = citationSchema.safeParse(entry);
    if (parsed.success) {
      citations.push(parsed.data);
    }
  }
  return citations;
}

/** Parses a stored `answer` JSON column, returning null when it is unusable. */
export function parseStoredAnswer(value: unknown): StoredAnswer | null {
  const parsed = storedAnswerSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
