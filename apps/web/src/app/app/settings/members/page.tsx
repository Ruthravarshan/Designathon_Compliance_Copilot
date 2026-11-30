import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, ShieldCheck } from "@phosphor-icons/react/dist/ssr";
import { MemberManager, type MemberManagerItem } from "@/components/members/member-manager";
import { UnauthorizedState } from "@/components/unauthorized-state";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { actorCan, getActor } from "@/server/auth/actor";
import { ROLES, canAssignRole, canRemoveMember } from "@/server/auth/rbac";
import { listWorkspaceMembers } from "@/server/compliance/service";

export const metadata: Metadata = { title: "Members" };
export const dynamic = "force-dynamic";

export default async function WorkspaceMembersPage() {
  const actor = await getActor();
  if (!actor) {
    redirect("/signin");
  }
  if (!actorCan(actor, "member:read")) {
    return <UnauthorizedState signedInAs={`${actor.name} · ${actor.role}`} />;
  }

  const members = await listWorkspaceMembers(actor);
  const ownerCount = members.filter((member) => member.role === "OWNER").length;
  const canUpdateRole = actorCan(actor, "member:update_role");
  const canRemove = actorCan(actor, "member:remove");

  const rows: MemberManagerItem[] = members.map((member) => {
    const isSelf = member.userId === actor.userId;
    // The actor must be allowed to touch the target's current role as well as
    // grant the new one, which keeps admins out of owner/admin rows.
    const canTouch = canAssignRole(actor.role, member.role);
    const assignableRoles =
      canUpdateRole && canTouch && !isSelf
        ? ROLES.filter((role) => canAssignRole(actor.role, role))
        : [];

    return {
      membershipId: member.membershipId,
      userId: member.userId,
      name: member.name,
      email: member.email,
      role: member.role,
      joinedAt: member.joinedAt.toISOString(),
      openTasks: member.openTasks,
      isSelf,
      canChangeRole: assignableRoles.length > 0,
      assignableRoles: [...assignableRoles],
      canRemove: canRemove && !isSelf && canRemoveMember(actor.role, member.role, ownerCount),
      isLastOwner: member.role === "OWNER" && ownerCount <= 1,
    };
  });

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
            Workspace / Members
          </p>
          <h1 className="mt-2 text-3xl font-medium tracking-[-0.03em] sm:text-4xl">Members</h1>
          <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-muted">
            Everyone with access to {actor.workspaceName}. Role changes take effect immediately and
            revoke the member&apos;s existing sessions; a workspace always keeps at least one owner.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="outline">
            <ShieldCheck size={12} weight="bold" aria-hidden="true" />
            {actor.role.toLowerCase()} access
          </Badge>
          <Link
            href="/app/settings"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-xs font-medium text-fg transition-colors hover:border-muted/60 hover:bg-surface-2"
          >
            <ArrowLeft size={13} weight="bold" aria-hidden="true" />
            Personal settings
          </Link>
        </div>
      </header>

      <MemberManager members={rows} ownerCount={ownerCount} />

      <Card className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div>
          <p className="text-sm font-semibold text-fg">Granting access</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Owners manage every role. Admins manage members and viewers only. New teammates join
            through the workspace invitation flow.
          </p>
        </div>
      </Card>
    </div>
  );
}
