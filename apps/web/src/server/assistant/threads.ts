import "server-only";
import { Prisma } from "@prisma/client";
import {
  MAX_MESSAGES_PER_THREAD,
  MAX_THREADS_PER_USER,
  DEFAULT_THREAD_TITLE,
  parseStoredAnswer,
  threadTitleSchema,
  toCitationList,
  type ThreadDetail,
  type ThreadMessage,
  type ThreadSummary,
} from "@/lib/assistant/thread";
import type { QaAnswer, QaCitation } from "@/lib/compliance/qa";
import { AppError, ERROR_CODES } from "@/lib/errors";
import type { Actor } from "@/server/auth/actor";
import { db } from "@/server/db";

const PREVIEW_LENGTH = 120;

function notFound(): never {
  throw new AppError(ERROR_CODES.NOT_FOUND, "That chat could not be found.");
}

function threadScope(actor: Actor) {
  return { userId: actor.userId, workspaceId: actor.workspaceId };
}

function previewOf(content: string): string {
  const collapsed = content.replace(/\s+/g, " ").trim();
  return collapsed.length > PREVIEW_LENGTH
    ? `${collapsed.slice(0, PREVIEW_LENGTH - 1).trimEnd()}…`
    : collapsed;
}

function modeOf(value: string | null): QaAnswer["mode"] {
  return value === "grounded" || value === "retrieval" ? value : undefined;
}

function toMessageView(message: {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  answer: Prisma.JsonValue | null;
  citations: Prisma.JsonValue | null;
  confidence: number | null;
  matched: boolean | null;
  mode: string | null;
  model: string | null;
  latencyMs: number | null;
  promptVersion: string | null;
  createdAt: Date;
}): ThreadMessage {
  if (message.role === "USER") {
    return {
      id: message.id,
      role: message.role,
      content: message.content,
      answer: null,
      citations: [],
      confidence: null,
      matched: null,
      mode: null,
      model: null,
      latencyMs: null,
      promptVersion: null,
      createdAt: message.createdAt.toISOString(),
    };
  }

  const stored = parseStoredAnswer(message.answer);
  const storedCitations: QaCitation[] = stored?.citations ?? [];
  const citations = toCitationList(message.citations);
  const mode = modeOf(message.mode);
  const model = message.model ?? stored?.model;
  const latencyMs = message.latencyMs ?? stored?.latencyMs;

  const answer: QaAnswer = {
    answer: stored?.answer ?? message.content,
    citations: citations.length > 0 ? citations : storedCitations,
    confidence: message.confidence ?? stored?.confidence ?? 0,
    matched: message.matched ?? stored?.matched ?? false,
    ...(mode ? { mode } : {}),
    ...(model ? { model } : {}),
    ...(typeof latencyMs === "number" ? { latencyMs } : {}),
  };

  return {
    id: message.id,
    role: message.role,
    content: message.content,
    answer,
    citations: answer.citations,
    confidence: answer.confidence,
    matched: answer.matched,
    mode: message.mode,
    model: message.model,
    latencyMs: message.latencyMs,
    promptVersion: message.promptVersion,
    createdAt: message.createdAt.toISOString(),
  };
}

export async function listThreads(
  actor: Actor,
  limit: number = MAX_THREADS_PER_USER,
): Promise<ThreadSummary[]> {
  const take = Number.isFinite(limit)
    ? Math.min(Math.max(Math.trunc(limit), 1), MAX_THREADS_PER_USER)
    : MAX_THREADS_PER_USER;
  const rows = await db.assistantThread.findMany({
    where: threadScope(actor),
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
    take,
    select: {
      id: true,
      title: true,
      createdAt: true,
      updatedAt: true,
      _count: { select: { messages: true } },
      messages: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: { content: true },
      },
    },
  });

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    messageCount: row._count.messages,
    preview: row.messages[0] ? previewOf(row.messages[0].content) : null,
  }));
}

export async function getThread(actor: Actor, threadId: string): Promise<ThreadDetail> {
  const thread = await db.assistantThread.findFirst({
    where: { id: threadId, ...threadScope(actor) },
    include: {
      messages: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });

  if (!thread) {
    notFound();
  }

  return {
    id: thread.id,
    title: thread.title,
    createdAt: thread.createdAt.toISOString(),
    updatedAt: thread.updatedAt.toISOString(),
    messages: thread.messages.map(toMessageView),
  };
}

function normalizeTitle(title: string): string {
  const parsed = threadTitleSchema.safeParse(title);
  if (!parsed.success) {
    throw new AppError(
      ERROR_CODES.BAD_REQUEST,
      parsed.error.issues[0]?.message ?? "Give the chat a short title.",
    );
  }
  return parsed.data;
}

/**
 * Thread cap policy: a user may keep 50 threads. When at the cap, the oldest
 * thread with no messages is pruned automatically; if every thread has
 * messages the create is refused with a clear error so nothing is lost.
 */
export async function createThread(
  actor: Actor,
  title?: string,
): Promise<{ id: string; title: string }> {
  const resolvedTitle = normalizeTitle(title?.trim() ? title : DEFAULT_THREAD_TITLE);
  const scope = threadScope(actor);

  return db.$transaction(async (tx) => {
    const count = await tx.assistantThread.count({ where: scope });

    if (count >= MAX_THREADS_PER_USER) {
      const empty = await tx.assistantThread.findFirst({
        where: { ...scope, messages: { none: {} } },
        orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
        select: { id: true },
      });

      if (!empty) {
        throw new AppError(
          ERROR_CODES.CONFLICT,
          `Chat history is full (${MAX_THREADS_PER_USER} threads). Delete an older chat to start a new one.`,
        );
      }

      await tx.assistantThread.deleteMany({ where: { id: empty.id, ...scope } });
    }

    return tx.assistantThread.create({
      data: { ...scope, title: resolvedTitle },
      select: { id: true, title: true },
    });
  });
}

export async function renameThread(
  actor: Actor,
  threadId: string,
  title: string,
): Promise<{ id: string; title: string }> {
  const resolvedTitle = normalizeTitle(title);
  const result = await db.assistantThread.updateMany({
    where: { id: threadId, ...threadScope(actor) },
    data: { title: resolvedTitle },
  });

  if (result.count === 0) {
    notFound();
  }

  return { id: threadId, title: resolvedTitle };
}

export async function deleteThread(actor: Actor, threadId: string): Promise<{ id: string }> {
  const result = await db.assistantThread.deleteMany({
    where: { id: threadId, ...threadScope(actor) },
  });

  if (result.count === 0) {
    notFound();
  }

  return { id: threadId };
}

export async function touchThread(actor: Actor, threadId: string): Promise<void> {
  const result = await db.assistantThread.updateMany({
    where: { id: threadId, ...threadScope(actor) },
    data: { updatedAt: new Date() },
  });

  if (result.count === 0) {
    notFound();
  }
}

async function appendMessage(
  actor: Actor,
  threadId: string,
  data: Omit<Prisma.AssistantMessageUncheckedCreateInput, "threadId">,
  reserveSlots = 0,
): Promise<{ id: string }> {
  return db.$transaction(async (tx) => {
    const thread = await tx.assistantThread.findFirst({
      where: { id: threadId, ...threadScope(actor) },
      select: { id: true },
    });

    if (!thread) {
      notFound();
    }

    const count = await tx.assistantMessage.count({ where: { threadId } });
    // A user message is always followed by an assistant message, so it reserves
    // two slots; this keeps the thread at or below the cap instead of letting a
    // generated answer arrive with no room to store it.
    if (count + 1 + reserveSlots > MAX_MESSAGES_PER_THREAD) {
      throw new AppError(
        ERROR_CODES.CONFLICT,
        `This chat reached ${MAX_MESSAGES_PER_THREAD} messages. Start a new chat to keep going.`,
      );
    }

    const message = await tx.assistantMessage.create({
      data: { threadId, ...data },
      select: { id: true },
    });

    await tx.assistantThread.update({
      where: { id: threadId },
      data: { updatedAt: new Date() },
    });

    return message;
  });
}

export async function appendUserMessage(
  actor: Actor,
  threadId: string,
  content: string,
): Promise<{ id: string }> {
  const question = content.trim();
  if (question.length < 1 || question.length > 500) {
    throw new AppError(ERROR_CODES.BAD_REQUEST, "Ask a question of 1 to 500 characters.");
  }

  return appendMessage(
    actor,
    threadId,
    {
      role: "USER",
      content: question,
    },
    1,
  );
}

export async function appendAssistantMessage(
  actor: Actor,
  threadId: string,
  answer: QaAnswer,
): Promise<{ id: string }> {
  return appendMessage(actor, threadId, {
    role: "ASSISTANT",
    content: answer.answer,
    answer: answer as unknown as Prisma.InputJsonValue,
    citations: answer.citations as unknown as Prisma.InputJsonValue,
    confidence: answer.confidence,
    matched: answer.matched,
    mode: answer.mode ?? null,
    model: answer.model ?? null,
    latencyMs:
      typeof answer.latencyMs === "number" ? Math.max(0, Math.round(answer.latencyMs)) : null,
  });
}
