import { z } from "zod";
import { AppError, ERROR_CODES } from "@/lib/errors";
import { fail, ok } from "@/lib/http";
import { THREAD_TITLE_MAX_LENGTH } from "@/lib/assistant/thread";
import { apiHeaders, readJson, requestIdFor } from "@/server/api";
import { requireActor } from "@/server/auth/actor";
import { deleteThread, getThread, renameThread } from "@/server/assistant/threads";
import { assertSameOrigin } from "@/server/rate-limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const renameSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Give the chat a short title.")
    .max(THREAD_TITLE_MAX_LENGTH, `Keep the title to ${THREAD_TITLE_MAX_LENGTH} characters.`),
});

async function readId(context: { params: Promise<{ id: string }> }): Promise<string> {
  const { id } = await context.params;
  if (!/^[a-z0-9]{10,64}$/i.test(id)) {
    throw new AppError(ERROR_CODES.BAD_REQUEST, "That chat id is not valid.");
  }
  return id;
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = requestIdFor();

  try {
    const actor = await requireActor("assistant:ask");
    const id = await readId(context);
    const thread = await getThread(actor, id);

    return ok({ thread }, { headers: apiHeaders(requestId) });
  } catch (error) {
    return fail(error, requestId);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = requestIdFor();

  try {
    assertSameOrigin(request);
    const actor = await requireActor("assistant:ask");
    const id = await readId(context);
    const body = await readJson(request, renameSchema);
    const thread = await renameThread(actor, id, body.title);

    return ok({ thread }, { headers: apiHeaders(requestId) });
  } catch (error) {
    return fail(error, requestId);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = requestIdFor();

  try {
    assertSameOrigin(request);
    const actor = await requireActor("assistant:ask");
    const id = await readId(context);
    await deleteThread(actor, id);

    return ok({ deleted: true, id }, { headers: apiHeaders(requestId) });
  } catch (error) {
    return fail(error, requestId);
  }
}
