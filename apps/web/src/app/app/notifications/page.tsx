import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NotificationsView } from "@/components/notifications/notifications-view";
import { getActor } from "@/server/auth/actor";
import { listNotifications } from "@/server/notifications/service";

export const metadata: Metadata = { title: "Notifications" };
export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const actor = await getActor();
  if (!actor) {
    redirect("/signin");
  }

  const { items, unread } = await listNotifications({
    workspaceId: actor.workspaceId,
    userId: actor.userId,
    limit: 100,
  });

  return (
    <NotificationsView
      items={items.map((item) => ({
        id: item.id,
        type: item.type,
        title: item.title,
        body: item.body,
        href: item.href,
        readAt: item.readAt ? item.readAt.toISOString() : null,
        createdAt: item.createdAt.toISOString(),
      }))}
      unreadCount={unread}
    />
  );
}
