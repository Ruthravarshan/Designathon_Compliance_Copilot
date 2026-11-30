import { AppError, ERROR_CODES } from "@/lib/errors";
import { fail, ok } from "@/lib/http";
import { apiHeaders, requestIdFor } from "@/server/api";
import { requireActor } from "@/server/auth/actor";
import { db } from "@/server/db";
import { markNotificationRead } from "@/server/notifications/service";
import { assertSameOrigin } from "@/server/rate-limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = requestIdFor();

  try {
    assertSameOrigin(request);
    const actor = await requireActor("workspace:read");

    const { id } = await context.params;
    if (!/^[a-z0-9]{10,64}$/i.test(id)) {
      throw new AppError(ERROR_CODES.BAD_REQUEST, "That notification id is not valid.");
    }

    const marked = await markNotificationRead(actor.workspaceId, actor.userId, id);
    if (marked) {
      return ok({ id, readAt: new Date().toISOString() }, { headers: apiHeaders(requestId) });
    }

    // markNotificationRead only reports rows that flipped from unread, so an
    // already-read notification must not look like a missing one.
    const existing = await db.notification.findFirst({
      where: { id, workspaceId: actor.workspaceId, userId: actor.userId },
      select: { readAt: true },
    });
    if (!existing) {
      throw new AppError(ERROR_CODES.NOT_FOUND, "That notification was not found.");
    }

    return ok(
      { id, readAt: existing.readAt ? existing.readAt.toISOString() : null },
      { headers: apiHeaders(requestId) },
    );
  } catch (error) {
    return fail(error, requestId);
  }
}
