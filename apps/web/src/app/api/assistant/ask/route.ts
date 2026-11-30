import { z } from "zod";
import { fail, ok } from "@/lib/http";
import { deriveThreadTitle } from "@/lib/assistant/thread";
import { apiHeaders, readJson, requestIdFor } from "@/server/api";
import {
  appendAssistantMessage,
  appendUserMessage,
  createThread,
} from "@/server/assistant/threads";
import { requireActor } from "@/server/auth/actor";
import { askComplianceQuestion } from "@/server/compliance/service";
import { assertSameOrigin, assistantLimiter, enforceLimit } from "@/server/rate-limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  question: z.string().trim().min(8, "Ask a full question.").max(500),
  threadId: z.string().trim().min(10).max(64).optional(),
});

export async function POST(request: Request) {
  const requestId = requestIdFor();

  try {
    assertSameOrigin(request);
    const actor = await requireActor("assistant:ask");
    await enforceLimit(assistantLimiter, actor.userId);
    const body = await readJson(request, bodySchema);

    // No thread supplied: start one titled from the question. The user message
    // is persisted before generation so a failed answer never loses the ask and
    // never fabricates an assistant turn.
    const threadId =
      body.threadId ?? (await createThread(actor, deriveThreadTitle(body.question))).id;

    await appendUserMessage(actor, threadId, body.question);

    const answer = await askComplianceQuestion(actor, body.question);
    await appendAssistantMessage(actor, threadId, answer);

    // Backward-compatible: answer fields stay at the top level of `data`.
    return ok({ ...answer, threadId }, { headers: apiHeaders(requestId) });
  } catch (error) {
    return fail(error, requestId);
  }
}
