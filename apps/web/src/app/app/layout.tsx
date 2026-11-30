import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { WorkbenchShell, type WorkbenchNavItem } from "@/components/shell/workbench-shell";
import { parseThemeCookie, THEME_COOKIE_NAME } from "@/components/theme/theme";
import { env } from "@/lib/env";
import { actorCan, getActor } from "@/server/auth/actor";
import { listNotifications } from "@/server/notifications/service";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await getActor();
  if (!actor) {
    redirect("/signin");
  }

  const cookieStore = await cookies();
  const initialTheme = parseThemeCookie(cookieStore.get(THEME_COOKIE_NAME)?.value, "light");

  const { items: notifications, unread: unreadNotifications } = await listNotifications({
    workspaceId: actor.workspaceId,
    userId: actor.userId,
    limit: 8,
  });

  const navItems: WorkbenchNavItem[] = [
    { href: "/app", label: "Overview", group: "Workbench", icon: "overview", exact: true },
    ...(actorCan(actor, "document:read")
      ? [
          {
            href: "/app/circulars",
            label: "Circulars",
            group: "Workbench" as const,
            icon: "circulars" as const,
          },
        ]
      : []),
    ...(actorCan(actor, "watch:read")
      ? [
          {
            href: "/app/watch",
            label: "Regulatory watch",
            group: "Workbench" as const,
            icon: "watch" as const,
          },
        ]
      : []),
    ...(actorCan(actor, "finding:read")
      ? [
          {
            href: "/app/findings",
            label: "Findings",
            group: "Workbench" as const,
            icon: "findings" as const,
          },
        ]
      : []),
    ...(actorCan(actor, "policy:read")
      ? [
          {
            href: "/app/policies",
            label: "Policies",
            group: "Workbench" as const,
            icon: "policies" as const,
          },
        ]
      : []),
    ...(actorCan(actor, "assistant:ask")
      ? [
          {
            href: "/app/assistant",
            label: "Policy Q&A",
            group: "Workbench" as const,
            icon: "assistant" as const,
          },
        ]
      : []),
    ...(actorCan(actor, "document:read")
      ? [
          {
            href: "/app/data",
            label: "Data discovery",
            group: "Workbench" as const,
            icon: "data" as const,
          },
        ]
      : []),
    ...(actorCan(actor, "audit:read")
      ? [
          {
            href: "/app/changes",
            label: "Change history",
            group: "Governance" as const,
            icon: "history" as const,
          },
          {
            href: "/app/audit",
            label: "Audit trail",
            group: "Governance" as const,
            icon: "audit" as const,
          },
        ]
      : []),
    ...(actorCan(actor, "email:send")
      ? [
          {
            href: "/app/settings/email",
            label: "Email settings",
            group: "Governance" as const,
            icon: "email" as const,
          },
        ]
      : []),
    ...(actorCan(actor, "member:read")
      ? [
          {
            href: "/app/settings/members",
            label: "Members",
            group: "Governance" as const,
            icon: "members" as const,
          },
        ]
      : []),
    {
      href: "/app/notifications",
      label: "Notifications",
      group: "Account" as const,
      icon: "notifications" as const,
    },
  ];

  return (
    <WorkbenchShell
      actor={{
        name: actor.name,
        email: actor.email,
        role: actor.role,
        workspaceName: actor.workspaceName,
        workspaceSlug: actor.workspaceSlug,
        isDemo: env.DEMO_MODE_ENABLED,
      }}
      navItems={navItems}
      initialTheme={initialTheme}
      unreadNotifications={unreadNotifications}
      notifications={notifications.map((item) => ({
        id: item.id,
        type: item.type,
        title: item.title,
        body: item.body,
        href: item.href,
        readAt: item.readAt ? item.readAt.toISOString() : null,
        createdAt: item.createdAt.toISOString(),
      }))}
    >
      {children}
    </WorkbenchShell>
  );
}
