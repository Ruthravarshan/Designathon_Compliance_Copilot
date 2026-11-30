"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowSquareOut,
  Books,
  ClockCounterClockwise,
  FilePdf,
  PencilSimple,
  Plus,
  Quotes,
  ShieldCheck,
  SpinnerGap,
  Trash,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/field";
import { ConfirmDialog, Sheet } from "@/components/ui/overlays";
import { AssistantCopy, type AssistantCitation } from "@/components/assistant-copy";
import type { ThreadDetail, ThreadMessage, ThreadSummary } from "@/lib/assistant/thread";
import { formatDate, formatPercent } from "@/lib/format";
import { cn } from "@/lib/cn";

type Citation = AssistantCitation;

interface Answer {
  answer: string;
  citations: Citation[];
  confidence: number;
  matched: boolean;
  mode?: "grounded" | "retrieval";
  model?: string;
  latencyMs?: number;
}

interface Turn {
  id: string;
  question: string;
  status: "pending" | "done" | "error";
  answer?: Answer;
  error?: string;
}

interface ApiErrorBody {
  error?: { message?: string; requestId?: string };
}

interface ThreadsResponse {
  data: { threads: ThreadSummary[] };
}

interface ThreadResponse {
  data: { thread: ThreadDetail };
}

interface AskResponse {
  data: Answer & { threadId: string };
}

interface AssistantPanelProps {
  grounded: boolean;
  model: string | null;
  initialThreads: ThreadSummary[];
}

const samples = [
  "How fast must we report a cyber incident to IRDAI?",
  "How long do we retain security logs?",
  "What does our policy say about consent withdrawal?",
  "Where is regulated payment data allowed to be stored?",
];

const MIN_QUESTION_LENGTH = 8;
const MAX_QUESTION_LENGTH = 500;

function answerFromMessage(message: ThreadMessage): Answer {
  if (message.answer) {
    return message.answer;
  }
  return {
    answer: message.content,
    citations: message.citations,
    confidence: message.confidence ?? 0,
    matched: message.matched ?? false,
    ...(message.mode === "grounded" || message.mode === "retrieval" ? { mode: message.mode } : {}),
    ...(message.model ? { model: message.model } : {}),
    ...(typeof message.latencyMs === "number" ? { latencyMs: message.latencyMs } : {}),
  };
}

/** Rebuilds the live turn list from persisted messages, oldest first. */
function turnsFromMessages(messages: readonly ThreadMessage[]): Turn[] {
  const turns: Turn[] = [];
  let current: Turn | null = null;

  for (const message of messages) {
    if (message.role === "USER") {
      current = {
        id: message.id,
        question: message.content,
        status: "error",
        error:
          "This question was saved, but no answer was completed. Ask it again to retry in this chat.",
      };
      turns.push(current);
      continue;
    }

    if (current) {
      current.status = "done";
      current.answer = answerFromMessage(message);
      delete current.error;
      continue;
    }

    turns.push({
      id: message.id,
      question: "Assistant",
      status: "done",
      answer: answerFromMessage(message),
    });
  }

  return turns;
}

function errorMessage(body: ApiErrorBody, fallback: string): string {
  return body.error?.message ?? fallback;
}

export function AssistantPanel({ grounded, model, initialThreads }: AssistantPanelProps) {
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [threads, setThreads] = useState<ThreadSummary[]>(initialThreads);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [resumeLoading, setResumeLoading] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<ThreadSummary | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [mutationPending, setMutationPending] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const loadTokenRef = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  const pending = turns.some((turn) => turn.status === "pending");
  const activeThread = threads.find((thread) => thread.id === activeThreadId) ?? null;

  useEffect(() => {
    return () => controllerRef.current?.abort();
  }, []);

  useEffect(() => {
    if (turns.length > 0) {
      endRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [turns]);

  const refreshThreads = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const response = await fetch("/api/assistant/threads", { cache: "no-store" });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
        setHistoryError(errorMessage(body, "Chat history could not be loaded."));
        return;
      }
      const body = (await response.json()) as ThreadsResponse;
      setThreads(body.data.threads);
      setHistoryError(null);
    } catch {
      setHistoryError("Chat history could not be loaded. Check that the app is running.");
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  function patchTurn(id: string, patch: Partial<Turn>) {
    setTurns((previous) => previous.map((turn) => (turn.id === id ? { ...turn, ...patch } : turn)));
  }

  function resetConversation() {
    controllerRef.current?.abort();
    controllerRef.current = null;
    loadTokenRef.current += 1;
    setTurns([]);
    setFormError(null);
    setDraft("");
    setActiveThreadId(null);
    setRenamingId(null);
    setResumeLoading(false);
    setHistoryOpen(false);
  }

  async function selectThread(thread: ThreadSummary) {
    if (pending) {
      return;
    }
    setHistoryOpen(false);
    if (thread.id === activeThreadId && turns.length > 0) {
      return;
    }

    const token = ++loadTokenRef.current;
    setResumeLoading(true);
    setHistoryError(null);
    setFormError(null);

    try {
      const response = await fetch(`/api/assistant/threads/${thread.id}`, { cache: "no-store" });
      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
        if (token === loadTokenRef.current) {
          setHistoryError(errorMessage(body, "That chat could not be opened."));
        }
        return;
      }

      const body = (await response.json()) as ThreadResponse;
      if (token !== loadTokenRef.current) {
        return;
      }
      setTurns(turnsFromMessages(body.data.thread.messages));
      setActiveThreadId(body.data.thread.id);
      setDraft("");
      setThreads((previous) =>
        previous.map((entry) =>
          entry.id === body.data.thread.id ? { ...entry, title: body.data.thread.title } : entry,
        ),
      );
    } catch {
      if (token === loadTokenRef.current) {
        setHistoryError("That chat could not be opened. Check that the app is running.");
      }
    } finally {
      if (token === loadTokenRef.current) {
        setResumeLoading(false);
      }
    }
  }

  async function ask(rawQuestion: string) {
    const question = rawQuestion.trim();
    if (question.length < MIN_QUESTION_LENGTH) {
      setFormError(`Ask a full question of at least ${MIN_QUESTION_LENGTH} characters.`);
      return;
    }
    if (pending) {
      return;
    }

    setFormError(null);
    setDraft("");

    const id = `${Date.now()}-${turns.length}`;
    setTurns((previous) => [...previous, { id, question, status: "pending" }]);

    const controller = new AbortController();
    controllerRef.current = controller;

    try {
      const response = await fetch("/api/assistant/ask", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          question,
          ...(activeThreadId ? { threadId: activeThreadId } : {}),
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
        patchTurn(id, {
          status: "error",
          error: errorMessage(body, "The question could not be answered."),
        });
        return;
      }

      const body = (await response.json()) as AskResponse;
      patchTurn(id, { status: "done", answer: body.data });
      if (body.data.threadId) {
        setActiveThreadId(body.data.threadId);
      }
      void refreshThreads();
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      patchTurn(id, {
        status: "error",
        error: "The server did not respond. Check that the app and database are running.",
      });
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(draft);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (pending) {
      return;
    }
    const submitShortcut = (event.metaKey || event.ctrlKey) && event.key === "Enter";
    if (event.key === "Enter" && (!event.shiftKey || submitShortcut)) {
      event.preventDefault();
      void ask(draft);
    }
  }

  function startRename(thread: ThreadSummary) {
    setRenamingId(thread.id);
    setRenameDraft(thread.title);
    setHistoryError(null);
  }

  async function submitRename(threadId: string) {
    const title = renameDraft.trim();
    if (title.length === 0) {
      setHistoryError("Give the chat a short title.");
      return;
    }

    setMutationPending(true);
    try {
      const response = await fetch(`/api/assistant/threads/${threadId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
        setHistoryError(errorMessage(body, "The chat could not be renamed."));
        return;
      }

      const body = (await response.json()) as {
        data: { thread: { id: string; title: string } };
      };
      setThreads((previous) =>
        previous.map((entry) =>
          entry.id === threadId ? { ...entry, title: body.data.thread.title } : entry,
        ),
      );
      setRenamingId(null);
      setHistoryError(null);
    } catch {
      setHistoryError("The chat could not be renamed. Check that the app is running.");
    } finally {
      setMutationPending(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) {
      return;
    }

    setMutationPending(true);
    setDeleteError(null);
    try {
      const response = await fetch(`/api/assistant/threads/${deleteTarget.id}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => ({}))) as ApiErrorBody;
        setDeleteError(errorMessage(body, "The chat could not be deleted."));
        return;
      }

      setThreads((previous) => previous.filter((entry) => entry.id !== deleteTarget.id));
      if (activeThreadId === deleteTarget.id) {
        resetConversation();
      }
      setDeleteTarget(null);
    } catch {
      setDeleteError("The chat could not be deleted. Check that the app is running.");
    } finally {
      setMutationPending(false);
    }
  }

  function renderHistory() {
    return (
      <div className="flex h-full flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">History</p>
          <button
            type="button"
            onClick={resetConversation}
            disabled={pending}
            className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line bg-surface px-3 text-[11px] font-medium text-fg transition-colors hover:bg-surface-2 disabled:opacity-50"
          >
            <Plus size={12} weight="bold" aria-hidden="true" />
            New chat
          </button>
        </div>

        {historyError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/35 bg-danger/10 px-3 py-2 text-[11px] leading-relaxed text-fg"
          >
            <WarningCircle
              size={14}
              weight="fill"
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-danger"
            />
            <span className="min-w-0 flex-1">{historyError}</span>
            <button
              type="button"
              onClick={() => void refreshThreads()}
              className="shrink-0 font-medium underline decoration-line underline-offset-2"
            >
              Retry
            </button>
          </div>
        ) : null}

        {historyLoading && threads.length === 0 ? (
          <div className="space-y-2" aria-busy="true">
            <div className="pp-skeleton h-12 rounded-xl" />
            <div className="pp-skeleton h-12 rounded-xl" />
            <div className="pp-skeleton h-12 rounded-xl" />
          </div>
        ) : threads.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line px-3 py-4 text-[11px] leading-relaxed text-muted">
            No saved chats yet. Ask a question and it is kept here for you.
          </p>
        ) : (
          <nav aria-label="Chat history" className="min-h-0 max-h-[60vh] flex-1 overflow-y-auto">
            <ul className="space-y-1">
              {threads.map((thread) => {
                const active = thread.id === activeThreadId;
                return (
                  <li key={thread.id} className="group">
                    {renamingId === thread.id ? (
                      <form
                        onSubmit={(event) => {
                          event.preventDefault();
                          void submitRename(thread.id);
                        }}
                        className="flex items-center gap-1 rounded-xl border border-brand/35 bg-surface px-1.5 py-1"
                      >
                        <input
                          autoFocus
                          value={renameDraft}
                          onChange={(event) => setRenameDraft(event.target.value)}
                          onKeyDown={(event) => {
                            if (event.key === "Escape") {
                              event.preventDefault();
                              setRenamingId(null);
                            }
                          }}
                          maxLength={60}
                          aria-label={`Rename ${thread.title}`}
                          className="min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 py-1 text-xs text-fg focus:border-brand focus:outline-none"
                        />
                        <button
                          type="submit"
                          disabled={mutationPending}
                          className="rounded-lg px-2 py-1 text-[11px] font-medium text-brand hover:bg-surface-2 disabled:opacity-50"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingId(null)}
                          aria-label="Cancel rename"
                          className="inline-flex size-7 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg"
                        >
                          <X size={12} weight="bold" aria-hidden="true" />
                        </button>
                      </form>
                    ) : (
                      <div
                        className={cn(
                          "flex items-start gap-1 rounded-xl border px-1.5 py-1.5 transition-colors",
                          active
                            ? "border-brand/35 bg-brand/10"
                            : "border-transparent hover:bg-surface-2",
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => void selectThread(thread)}
                          disabled={pending}
                          aria-current={active ? "true" : undefined}
                          className="min-w-0 flex-1 rounded-lg px-1.5 py-1 text-left disabled:opacity-60"
                        >
                          <span className="block truncate text-xs font-medium text-fg">
                            {thread.title}
                          </span>
                          <span className="mt-0.5 block truncate font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                            {formatDate(thread.updatedAt)} · {thread.messageCount}{" "}
                            {thread.messageCount === 1 ? "message" : "messages"}
                          </span>
                          {thread.preview ? (
                            <span className="mt-1 block truncate text-[11px] text-muted">
                              {thread.preview}
                            </span>
                          ) : null}
                        </button>
                        <div className="flex shrink-0 items-center gap-0.5 md:opacity-0 md:transition-opacity md:group-hover:opacity-100 md:group-focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => startRename(thread)}
                            disabled={pending}
                            aria-label={`Rename ${thread.title}`}
                            className="inline-flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-fg disabled:opacity-50"
                          >
                            <PencilSimple size={13} weight="bold" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget(thread);
                            }}
                            disabled={pending}
                            aria-label={`Delete ${thread.title}`}
                            className="inline-flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-50"
                          >
                            <Trash size={13} weight="bold" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </nav>
        )}

        <p className="mt-auto border-t border-line pt-3 text-[11px] leading-relaxed text-muted">
          Chats are private to you in this workspace. Delete a chat to remove its questions and
          answers.
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[248px_minmax(0,1fr)]">
        <aside className="hidden lg:block">
          <Card className="p-4 lg:sticky lg:top-4">{renderHistory()}</Card>
        </aside>

        <div className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-2 lg:hidden">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-xs font-medium text-fg transition-colors hover:bg-surface-2"
            >
              <ClockCounterClockwise size={14} weight="bold" aria-hidden="true" />
              History
            </button>
            <span className="min-w-0 truncate text-xs text-muted">
              {activeThread?.title ?? "New chat"}
            </span>
          </div>

          <div className="grid gap-4 xl:grid-cols-[1.25fr_0.75fr]">
            <div className="space-y-4">
              <Card className="p-5">
                <form onSubmit={onSubmit}>
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="question"
                      className="block font-mono text-[10px] uppercase tracking-[0.16em] text-muted"
                    >
                      {turns.length === 0 ? "Ask the register" : "Ask a follow-up"}
                    </label>
                    <span className="hidden font-mono text-[10px] text-muted sm:inline">
                      Enter to ask · Shift+Enter for a new line
                    </span>
                  </div>
                  <Textarea
                    id="question"
                    value={draft}
                    disabled={pending}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={onKeyDown}
                    maxLength={MAX_QUESTION_LENGTH}
                    className="mt-2 min-h-[96px] text-[14px]"
                    placeholder="e.g. How fast must we report a cyber incident to IRDAI?"
                  />
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                      {draft.length}/{MAX_QUESTION_LENGTH}
                    </span>
                    <div className="flex items-center gap-2">
                      {turns.length > 0 ? (
                        <button
                          type="button"
                          disabled={pending}
                          onClick={resetConversation}
                          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-xs font-medium text-muted transition-colors hover:bg-surface-2 hover:text-fg disabled:opacity-50"
                        >
                          <Plus size={13} weight="bold" aria-hidden="true" />
                          New chat
                        </button>
                      ) : null}
                      <button
                        type="submit"
                        disabled={pending}
                        className="inline-flex h-10 items-center gap-2 rounded-full bg-brand px-4 text-sm font-medium text-brand-ink transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {pending ? (
                          <>
                            <SpinnerGap
                              size={15}
                              weight="bold"
                              className="animate-spin"
                              aria-hidden="true"
                            />
                            Asking
                          </>
                        ) : (
                          <>
                            Ask
                            <ArrowRight size={15} weight="bold" aria-hidden="true" />
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </form>

                {turns.length === 0 ? (
                  <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                    {samples.map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        disabled={pending}
                        onClick={() => void ask(sample)}
                        className="rounded-full border border-line bg-surface px-3 py-1.5 text-left text-xs text-muted transition-colors hover:border-brand/35 hover:text-fg disabled:opacity-60"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                ) : null}
              </Card>

              {formError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-danger/35 bg-danger/10 px-4 py-3 text-sm text-fg"
                >
                  <WarningCircle
                    size={16}
                    weight="fill"
                    aria-hidden="true"
                    className="mt-0.5 shrink-0 text-danger"
                  />
                  <span>
                    <span className="font-semibold">Error:</span> {formError}
                  </span>
                </div>
              ) : null}

              <div className="space-y-4" aria-live="polite">
                {resumeLoading ? (
                  <Card className="space-y-3 p-5" aria-busy="true">
                    <div className="pp-skeleton h-3 w-24 rounded-full" />
                    <div className="pp-skeleton h-4 w-full rounded-full" />
                    <div className="pp-skeleton h-4 w-5/6 rounded-full" />
                    <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                      Loading saved chat
                    </p>
                  </Card>
                ) : null}

                {!resumeLoading
                  ? turns.map((turn) => (
                      <div key={turn.id} className="space-y-3">
                        <div className="rounded-2xl border border-line bg-surface-2/70 px-5 py-3">
                          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                            You
                          </p>
                          <p className="mt-1 text-sm leading-relaxed text-fg">{turn.question}</p>
                        </div>

                        {turn.status === "pending" ? (
                          <Card className="space-y-3 p-5" aria-busy="true">
                            <div className="pp-skeleton h-3 w-24 rounded-full" />
                            <div className="pp-skeleton h-4 w-full rounded-full" />
                            <div className="pp-skeleton h-4 w-5/6 rounded-full" />
                            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                              Searching policies, controls, and clauses
                            </p>
                          </Card>
                        ) : null}

                        {turn.status === "error" ? (
                          <div
                            role="alert"
                            className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
                          >
                            <WarningCircle
                              size={16}
                              weight="bold"
                              aria-hidden="true"
                              className="mt-0.5 shrink-0"
                            />
                            <span>{turn.error}</span>
                          </div>
                        ) : null}

                        {turn.status === "done" && turn.answer ? (
                          <AnswerCard answer={turn.answer} />
                        ) : null}
                      </div>
                    ))
                  : null}
                <div ref={endRef} />
              </div>

              {turns.length === 0 && !resumeLoading ? (
                <Card className="px-6 py-10 text-center">
                  <Books
                    size={28}
                    weight="bold"
                    aria-hidden="true"
                    className="mx-auto text-brand dark:text-support"
                  />
                  <p className="mt-3 text-sm font-medium">
                    {grounded
                      ? "Answers are written from your register, then checked."
                      : "The answer comes from your register."}
                  </p>
                  <p className="mx-auto mt-1.5 max-w-[52ch] text-xs leading-relaxed text-muted">
                    {grounded
                      ? "The assistant drafts an answer from the retrieved passages. Every citation is checked against the exact clause text before it is shown; an answer without a verified citation is refused."
                      : "This is retrieval, not generation. The response quotes the best-matching policy, control, or clause and lists its citations. If nothing matches, it says so."}
                  </p>
                </Card>
              ) : null}
            </div>

            <div className="space-y-4">
              <Card className="p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                  Engine
                </p>
                <p className="mt-3 text-sm font-medium">
                  {grounded ? "Grounded, with retrieval fallback" : "Extractive answers"}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">
                  {grounded
                    ? `Answers are drafted by ${model ?? "Gemini"} over retrieved passages when the model is reachable; if it is not, the panel quotes the best-matching clause instead and labels the answer Retrieval. A quote that is not a verbatim substring of its source rejects a drafted answer.`
                    : "No model is configured in this environment. Answers are extractive quotes from the register; nothing is generated."}
                </p>
              </Card>

              <Card className="p-5">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                  What it reads
                </p>
                <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted">
                  <li className="flex gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 size-1 shrink-0 rounded-full bg-brand dark:bg-support"
                    />
                    Internal policies and controls in this workspace
                  </li>
                  <li className="flex gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 size-1 shrink-0 rounded-full bg-brand dark:bg-support"
                    />
                    Every stored clause from the ingested circulars
                  </li>
                  <li className="flex gap-2">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 size-1 shrink-0 rounded-full bg-brand dark:bg-support"
                    />
                    Labels and owners, so the citation is addressable
                  </li>
                </ul>
              </Card>

              <Card className="p-5">
                <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                  <ShieldCheck size={14} weight="bold" aria-hidden="true" className="text-brand" />
                  Safety rails
                </p>
                <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted">
                  <li>
                    Every citation is checked against the exact passage; unverified answers are
                    refused.
                  </li>
                  <li>No answers without a matching passage.</li>
                  <li>No legal conclusion, no approval, no policy edit.</li>
                  <li>No cross-workspace retrieval; every query is scoped to your workspace.</li>
                  <li>
                    Questions are stored only in this workspace&apos;s private history for you; raw
                    questions are never written to server logs.
                  </li>
                </ul>
              </Card>

              <p className="px-1 text-[11px] leading-relaxed text-muted">
                Not legal advice. Confirm material decisions with the compliance office.
              </p>
            </div>
          </div>
        </div>
      </div>

      <Sheet open={historyOpen} title="Chat history" onClose={() => setHistoryOpen(false)}>
        {renderHistory()}
      </Sheet>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete this chat?"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" and its ${deleteTarget.messageCount} ${
                deleteTarget.messageCount === 1 ? "message" : "messages"
              } will be permanently removed from your history.`
            : ""
        }
        confirmLabel="Delete chat"
        variant="danger"
        pending={mutationPending}
        error={deleteError}
        onConfirm={() => void confirmDelete()}
        onClose={() => {
          if (!mutationPending) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      />
    </>
  );
}

function AnswerCard({ answer }: { answer: Answer }) {
  const groundedAnswer = answer.mode === "grounded";

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface-2/60 px-5 py-3">
        <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
          <Quotes
            size={14}
            weight="bold"
            aria-hidden="true"
            className="text-brand dark:text-support"
          />
          {!answer.matched ? "Refused" : groundedAnswer ? "Grounded answer" : "Retrieval answer"}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={groundedAnswer && answer.matched ? "brand" : "outline"}>
            {!answer.matched ? "No matching passage" : groundedAnswer ? "Grounded" : "Extractive"}
          </Badge>
          {answer.matched ? (
            <>
              <Badge tone={answer.citations.length > 0 ? "brand" : "outline"}>
                {answer.citations.length} citations
              </Badge>
              <Badge tone="outline">Confidence {formatPercent(answer.confidence)}</Badge>
            </>
          ) : null}
          <AssistantCopy answer={answer.answer} citations={answer.citations} />
        </div>
      </div>

      <div className="p-5">
        <p className={cn("text-[15px] leading-relaxed", answer.matched ? "text-fg" : "text-muted")}>
          {answer.answer}
        </p>

        {answer.citations.length > 0 ? (
          <div className="mt-5 space-y-2 border-t border-line pt-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
              Citations
            </p>
            {answer.citations.map((citation, index) => (
              <div key={`${citation.id}-${index}`} className="rounded-xl bg-surface-2 px-4 py-3">
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-brand dark:text-support">
                  [{index + 1}] {citation.label}
                  {typeof citation.pageNumber === "number" ? (
                    <span className="ml-1.5 normal-case tracking-normal text-muted">
                      · page {citation.pageNumber}
                    </span>
                  ) : null}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-muted">“{citation.quote}”</p>
                <CitationActions citation={citation} />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-5 rounded-xl border border-danger/25 bg-danger/5 px-4 py-3 text-xs leading-relaxed text-muted">
            No verified passage supports an answer. The assistant escalates rather than invent one.
            Route the question to the compliance office before acting.
          </div>
        )}

        {answer.matched ? (
          <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
            {groundedAnswer
              ? `Drafted by ${answer.model ?? "Gemini"} from retrieved passages`
              : "Extractive retrieval · deterministic"}
            {typeof answer.latencyMs === "number" ? ` · ${answer.latencyMs} ms` : ""}
          </p>
        ) : null}
      </div>
    </Card>
  );
}

const actionClass =
  "inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2.5 py-1 text-[11px] font-medium text-muted transition-colors hover:border-brand/40 hover:text-fg";

function CitationActions({ citation }: { citation: Citation }) {
  const page = typeof citation.pageNumber === "number" ? citation.pageNumber : null;
  const pdfHref = citation.pdfUrl ? `${citation.pdfUrl}${page ? `#page=${page}` : ""}` : undefined;
  const workspaceLabel =
    citation.kind === "policy"
      ? "Open policy"
      : citation.kind === "control"
        ? "Open controls"
        : "Open circular";

  if (!citation.webUrl && !pdfHref && !citation.workspaceUrl) {
    return null;
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {citation.webUrl ? (
        <a href={citation.webUrl} target="_blank" rel="noopener noreferrer" className={actionClass}>
          <ArrowSquareOut size={12} weight="bold" aria-hidden="true" />
          Web page
        </a>
      ) : null}
      {pdfHref ? (
        <a href={pdfHref} target="_blank" rel="noopener noreferrer" className={actionClass}>
          <FilePdf size={12} weight="bold" aria-hidden="true" />
          PDF{page ? ` · p. ${page}` : ""}
        </a>
      ) : null}
      {citation.workspaceUrl ? (
        <Link href={citation.workspaceUrl} className={actionClass}>
          {workspaceLabel}
          <ArrowRight size={12} weight="bold" aria-hidden="true" />
        </Link>
      ) : null}
    </div>
  );
}
