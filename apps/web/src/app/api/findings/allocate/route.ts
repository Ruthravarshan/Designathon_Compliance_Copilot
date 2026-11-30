import { z } from "zod";
import { fail, ok } from "@/lib/http";
import { apiHeaders, readJson, requestIdFor } from "@/server/api";
import { requireActor } from "@/server/auth/actor";
import { allocateFindingTasks } from "@/server/compliance/service";
import { ALLOCATION_MODES } from "@/server/compliance/allocation";
import { assertSameOrigin, enforceLimit, reviewLimiter } from "@/server/rate-limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  mode: z.enum(ALLOCATION_MODES).default("least_loaded"),
  reassign: z.boolean().default(false),
  findingIds: z
    .array(z.string().regex(/^[a-z0-9]{10,64}$/i, "That finding id is not valid."))
    .max(100)
    .optional(),
});

export async function POST(request: Request) {
  const requestId = requestIdFor();

  try {
    assertSameOrigin(request);
    const actor = await requireActor("finding:review");
    await enforceLimit(reviewLimiter, actor.userId);

    const body = await readJson(request, bodySchema);

    const result = await allocateFindingTasks(actor, {
      mode: body.mode,
      reassign: body.reassign,
      ...(body.findingIds && body.findingIds.length > 0
        ? { findingIds: [...new Set(body.findingIds)] }
        : {}),
    });

    return ok(result, { headers: apiHeaders(requestId) });
  } catch (error) {
    return fail(error, requestId);
  }
}
