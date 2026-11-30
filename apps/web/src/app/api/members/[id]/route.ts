import { z } from "zod";
import { AppError, ERROR_CODES } from "@/lib/errors";
import { fail, ok } from "@/lib/http";
import { apiHeaders, readJson, requestIdFor } from "@/server/api";
import { requireActor } from "@/server/auth/actor";
import { ROLES } from "@/server/auth/rbac";
import { removeMember, updateMemberRole } from "@/server/compliance/service";
import { assertSameOrigin } from "@/server/rate-limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  role: z.enum(ROLES),
});

function membershipIdFrom(value: string): string {
  if (!/^[a-z0-9]{10,64}$/i.test(value)) {
    throw new AppError(ERROR_CODES.BAD_REQUEST, "That member id is not valid.");
  }
  return value;
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = requestIdFor();

  try {
    assertSameOrigin(request);
    const actor = await requireActor("member:update_role");
    const { id } = await context.params;
    const body = await readJson(request, bodySchema);

    const result = await updateMemberRole(actor, membershipIdFrom(id), body.role);

    return ok(result, { headers: apiHeaders(requestId) });
  } catch (error) {
    return fail(error, requestId);
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = requestIdFor();

  try {
    assertSameOrigin(request);
    const actor = await requireActor("member:remove");
    const { id } = await context.params;

    const result = await removeMember(actor, membershipIdFrom(id));

    return ok({ ...result, removed: true }, { headers: apiHeaders(requestId) });
  } catch (error) {
    return fail(error, requestId);
  }
}
