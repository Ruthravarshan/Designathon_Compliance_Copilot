import { z } from "zod";
import { AppError, ERROR_CODES } from "@/lib/errors";
import { fail, ok } from "@/lib/http";
import { apiHeaders, readJson, requestIdFor } from "@/server/api";
import { requireActor } from "@/server/auth/actor";
import { listNotifications, markAllNotificationsRead } from "@/server/notifications/service";
import { assertSameOrigin, enforceLimit, reviewLimiter } from "@/server/rate-limits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(30),
  unreadOnly: z.enum(["true", "false"]).default("false"),
});

const actionSchema = z.object({ action: z.literal("mark_all_read") });

export async function GET(request: Request) {
  const requestId = requestIdFor();

  try {
    const actor = await requireActor("workspace:read");

    const searchParams = new URL(request.url).searchParams;
    const parsed = querySchema.safeParse({
      limit: searchParams.get("limit") ?? undefined,
      unreadOnly: searchParams.get("unreadOnly") ?? undefined,
    });
    if (!parsed.success) {
      throw new AppError(ERROR_CODES.BAD_REQUEST, "The notification query is not valid.");
    }

    const { items, unread } = await listNotifications({
      workspaceId: actor.workspaceId,
      userId: actor.userId,
      limit: parsed.data.limit,
      unreadOnly: parsed.data.unreadOnly === "true",
    });

    return ok(
      {
        items: items.map((item) => ({
          id: item.id,
          type: item.type,
          title: item.title,
          body: item.body,
          href: item.href,
          readAt: item.readAt ? item.readAt.toISOString() : null,
          createdAt: item.createdAt.toISOString(),
        })),
        unread,
      },
      { headers: apiHeaders(requestId) },
    );
  } catch (error) {
    return fail(error, requestId);
  }
}

export async function POST(request: Request) {
  const requestId = requestIdFor();

  try {
    assertSameOrigin(request);
    const actor = await requireActor("workspace:read");
    // No dedicated notification limiter exists; reuse the shared mutation
    // bucket so mark-all-read cannot be hammered.
    await enforceLimit(reviewLimiter, actor.userId);

    await readJson(request, actionSchema);
    const updated = await markAllNotificationsRead(actor.workspaceId, actor.userId);

    return ok({ updated, unread: 0 }, { headers: apiHeaders(requestId) });
  } catch (error) {
    return fail(error, requestId);
  }
}
