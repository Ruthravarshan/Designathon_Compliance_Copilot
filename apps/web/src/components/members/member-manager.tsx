"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UserMinus, WarningCircle } from "@phosphor-icons/react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { parseApiResponse } from "@/components/ui/api-helpers";
import { Select } from "@/components/ui/field";
import { ConfirmDialog } from "@/components/ui/overlays";
import { RoleBadge } from "@/components/ui/status-badge";
import { formatDate, humanize } from "@/lib/format";

export interface MemberManagerItem {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  role: string;
  joinedAt: string;
  openTasks: number;
  isSelf: boolean;
  canChangeRole: boolean;
  assignableRoles: string[];
  canRemove: boolean;
  isLastOwner: boolean;
}

interface FeedbackError {
  message: string;
  requestId: string | null;
}

export function MemberManager({
  members,
  ownerCount,
}: {
  members: readonly MemberManagerItem[];
  ownerCount: number;
}) {
  const router = useRouter();
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string>>({});
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<FeedbackError | null>(null);
  const [removeTarget, setRemoveTarget] = useState<MemberManagerItem | null>(null);
  const [removePending, setRemovePending] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  async function changeRole(member: MemberManagerItem, nextRole: string): Promise<void> {
    if (nextRole === member.role || pendingId) {
      return;
    }

    setRoleDrafts((drafts) => ({ ...drafts, [member.membershipId]: nextRole }));
    setPendingId(member.membershipId);
    setNotice(null);
    setError(null);

    try {
      const response = await fetch(`/api/members/${member.membershipId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      const parsed = await parseApiResponse<{ userId: string; role: string | null }>(response);

      if (!parsed.ok) {
        setRoleDrafts((drafts) => {
          const next = { ...drafts };
          delete next[member.membershipId];
          return next;
        });
        setError({
          message: parsed.error.message,
          requestId: parsed.error.requestId ?? null,
        });
        return;
      }

      setRoleDrafts((drafts) => {
        const next = { ...drafts };
        delete next[member.membershipId];
        return next;
      });
      setNotice(`${member.name} is now ${humanize(parsed.data.role ?? nextRole)}.`);
      router.refresh();
    } catch {
      setRoleDrafts((drafts) => {
        const next = { ...drafts };
        delete next[member.membershipId];
        return next;
      });
      setError({
        message: "The role change did not reach the server. Check your connection and retry.",
        requestId: null,
      });
    } finally {
      setPendingId(null);
    }
  }

  async function confirmRemove(): Promise<void> {
    if (!removeTarget) {
      return;
    }

    setRemovePending(true);
    setRemoveError(null);

    try {
      const response = await fetch(`/api/members/${removeTarget.membershipId}`, {
        method: "DELETE",
      });
      const parsed = await parseApiResponse<{ userId: string; removed: boolean }>(response);

      if (!parsed.ok) {
        setRemoveError(parsed.error.message);
        return;
      }

      setNotice(`${removeTarget.name} was removed from this workspace.`);
      setRemoveTarget(null);
      router.refresh();
    } catch {
      setRemoveError("The request did not complete. Check your connection and retry.");
    } finally {
      setRemovePending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div aria-live="polite" className="space-y-2">
        {notice ? (
          <p
            role="status"
            className="rounded-xl border border-brand/30 bg-brand/10 px-4 py-3 text-sm text-fg"
          >
            {notice}
          </p>
        ) : null}
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-danger/35 bg-danger/10 px-4 py-3 text-sm text-fg"
          >
            <WarningCircle
              size={16}
              weight="fill"
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-danger"
            />
            <div className="min-w-0">
              <p>
                <span className="font-semibold">Error:</span> {error.message}
              </p>
              {error.requestId ? (
                <p className="mt-1 font-mono text-[11px] text-muted">
                  Request ID: {error.requestId}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>

      <Card className="overflow-hidden">
        <div className="hidden grid-cols-[minmax(0,1fr)_10rem_6rem_7rem_6rem] gap-4 border-b border-line bg-surface-2 px-5 py-2.5 font-mono text-[9px] uppercase tracking-[0.16em] text-muted lg:grid">
          <span>Member</span>
          <span>Role</span>
          <span>Open tasks</span>
          <span>Joined</span>
          <span className="text-right">Access</span>
        </div>

        <ul className="divide-y divide-line">
          {members.map((member) => {
            const draft = roleDrafts[member.membershipId];
            const selectedRole = draft ?? member.role;
            const pending = pendingId === member.membershipId;
            const editable = member.canChangeRole && member.assignableRoles.length > 0;

            return (
              <li
                key={member.membershipId}
                className="grid gap-3 px-5 py-4 lg:grid-cols-[minmax(0,1fr)_10rem_6rem_7rem_6rem] lg:items-center lg:gap-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={member.name} size="sm" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-fg">{member.name}</p>
                      {member.isSelf ? <Badge tone="outline">You</Badge> : null}
                    </div>
                    <p className="truncate font-mono text-xs text-muted">{member.email}</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted lg:hidden">
                    Role
                  </span>
                  {editable ? (
                    <Select
                      aria-label={`Role for ${member.name}`}
                      value={selectedRole}
                      disabled={pending}
                      onChange={(event) => void changeRole(member, event.target.value)}
                      className="h-10 min-h-9 w-full py-1 text-xs"
                    >
                      {!member.assignableRoles.includes(member.role) ? (
                        <option value={member.role} disabled>
                          {humanize(member.role)}
                        </option>
                      ) : null}
                      {member.assignableRoles.map((role) => (
                        <option key={role} value={role}>
                          {humanize(role)}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <RoleBadge role={member.role} />
                  )}
                  {pending ? (
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
                      Saving…
                    </span>
                  ) : null}
                </div>

                <p className="text-xs text-muted tabular-nums">
                  <span className="mr-1.5 font-mono text-[10px] uppercase tracking-[0.1em] lg:hidden">
                    Tasks
                  </span>
                  {member.openTasks}
                </p>

                <p className="text-xs text-muted">
                  <span className="mr-1.5 font-mono text-[10px] uppercase tracking-[0.1em] lg:hidden">
                    Joined
                  </span>
                  {formatDate(member.joinedAt)}
                </p>

                <div className="flex items-center justify-start gap-2 lg:justify-end">
                  {member.canRemove ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={pending}
                      onClick={() => {
                        setRemoveError(null);
                        setRemoveTarget(member);
                      }}
                    >
                      <UserMinus size={14} weight="bold" aria-hidden="true" />
                      Remove
                    </Button>
                  ) : (
                    <span className="text-xs text-muted">
                      {member.isSelf ? "Your account" : member.isLastOwner ? "Last owner" : "—"}
                    </span>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
        {members.length} member{members.length === 1 ? "" : "s"} · {ownerCount} owner
        {ownerCount === 1 ? "" : "s"}
      </p>

      <ConfirmDialog
        open={removeTarget !== null}
        title={removeTarget ? `Remove ${removeTarget.name}?` : "Remove member?"}
        description="They lose access to this workspace immediately and every signed-in session is revoked. Findings already assigned to them stay on the record."
        confirmLabel="Remove member"
        variant="danger"
        pending={removePending}
        error={removeError}
        onConfirm={() => void confirmRemove()}
        onClose={() => {
          if (!removePending) {
            setRemoveTarget(null);
            setRemoveError(null);
          }
        }}
      />
    </div>
  );
}
