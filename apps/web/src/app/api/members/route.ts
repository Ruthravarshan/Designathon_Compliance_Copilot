import { fail, ok } from "@/lib/http";
import { apiHeaders, requestIdFor } from "@/server/api";
import { requireActor } from "@/server/auth/actor";
import { listWorkspaceMembers } from "@/server/compliance/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const requestId = requestIdFor();

  try {
    const actor = await requireActor("member:read");
    const members = await listWorkspaceMembers(actor);

    return ok(
      {
        members,
        ownerCount: members.filter((member) => member.role === "OWNER").length,
        selfUserId: actor.userId,
      },
      { headers: apiHeaders(requestId) },
    );
  } catch (error) {
    return fail(error, requestId);
  }
}
