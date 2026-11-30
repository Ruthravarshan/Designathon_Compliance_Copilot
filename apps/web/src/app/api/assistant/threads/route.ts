import { z } from "zod";
import { fail, ok } from "@/lib/http";
import { THREAD_TITLE_MAX_LENGTH } from "@/lib/assistant/thread";
import { apiHeaders, readJson, requestIdFor } from "@/server/api";
import { requireActor } from "@/server/auth/actor";
import { createThread, listThreads } from "@/server/assistant/threads";
import { assertSameOrigin, assistantLimiter, enforceLimit } from "@/server/rate-limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSchema = z.object({
  title: z.string().trim().min(1).max(THREAD_TITLE_MAX_LENGTH).optional(),
});

export async function GET() {
  const requestId = requestIdFor();

  try {
    const actor = await requireActor("assistant:ask");
    const threads = await listThreads(actor);

    return ok({ threads }, { headers: apiHeaders(requestId) });
  } catch (error) {
    return fail(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = requestIdFor();

  try {
    assertSameOrigin(request);
    const actor = await requireActor("assistant:ask");
    await enforceLimit(assistantLimiter, actor.userId);
    const body = await readJson(request, createSchema);
    const thread = await createThread(actor, body.title);

    return ok({ thread }, { status: 201, headers: apiHeaders(requestId) });
  } catch (error) {
    return fail(error, requestId);
  }
}
