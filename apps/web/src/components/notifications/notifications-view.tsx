"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  Check,
  CloudArrowDown,
  Pulse,
  SealCheck,
  ShieldCheck,
  UserPlus,
  UsersThree,
} from "@phosphor-icons/react";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import {
  notificationTypeLabel,
  notificationTypeTone,
  relativeTime,
} from "@/lib/notifications/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState, ErrorState } from "@/components/ui/states";
import type { NotificationItem } from "@/components/shell/notification-bell";

const TYPE_ICONS: Record<string, typeof Bell> = {
  INGESTION: CloudArrowDown,
  ASSIGNMENT: UserPlus,
  REVIEW: SealCheck,
  POLICY_CHECK: ShieldCheck,
  WATCH: Pulse,
  MEMBER: UsersThree,
  SYSTEM: Bell,
};

interface ApiErrorBody {
  error?: { message?: string };
}

type FailedAction = { kind: "all" } | { kind: "one"; id: string };

export function NotificationsView({
  items,
  unreadCount,
}: {
  items: readonly NotificationItem[];
  unreadCount: number;
}) {
  const router = useRouter();
  const [markingAll, setMarkingAll] = useState(false);
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<FailedAction | null>(null);
  const [announcement, setAnnouncement] = useState("");

  // Background events land in the inbox while this page stays open.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }, 60_000);
    return () => clearInterval(timer);
  }, [router]);

  async function markAllRead() {
    if (markingAll) {
      return;
    }
    setMarkingAll(true);
    setError(null);
    setFailed(null);

    try {
      const response = await fetch("/api/notifications", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "mark_all_read" }),
      });

      if (!response.ok) {
        const parsed = (await response.json().catch(() => ({}))) as ApiErrorBody;
        throw new Error(parsed.error?.message ?? "Notifications could not be updated.");
      }

      setAnnouncement(
        unreadCount === 1
          ? "1 notification marked as read."
          : `${unreadCount} notifications marked as read.`,
      );
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Notifications could not be updated.");
      setFailed({ kind: "all" });
    } finally {
      setMarkingAll(false);
    }
  }

  async function markRead(id: string) {
    if (pendingId) {
      return;
    }
    setPendingId(id);
    setError(null);
    setFailed(null);

    try {
      const response = await fetch(`/api/notifications/${encodeURIComponent(id)}/read`, {
        method: "POST",
      });

      if (!response.ok) {
        const parsed = (await response.json().catch(() => ({}))) as ApiErrorBody;
        throw new Error(parsed.error?.message ?? "That notification could not be marked as read.");
      }

      setAnnouncement("Notification marked as read.");
      router.refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "That notification could not be marked as read.",
      );
      setFailed({ kind: "one", id });
    } finally {
      setPendingId(null);
    }
  }

  function retryFailed() {
    if (!failed) {
      return;
    }
    if (failed.kind === "all") {
      void markAllRead();
      return;
    }
    void markRead(failed.id);
  }

  return (
    <div className="mx-auto max-w-[820px] space-y-6">
      <PageHeader
        title="Notifications"
        subtitle={
          unreadCount > 0
            ? `${unreadCount} unread workspace notification${unreadCount === 1 ? "" : "s"}.`
            : "All caught up across your workspace notifications."
        }
        action={
          unreadCount > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              pending={markingAll}
              pendingLabel="Marking read..."
              onClick={() => void markAllRead()}
            >
              <Check size={14} weight="bold" aria-hidden="true" />
              Mark all read
            </Button>
          ) : undefined
        }
      />

      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {error ? (
        <ErrorState
          title="Notifications could not be updated."
          message={error}
          onRetry={failed ? retryFailed : undefined}
        />
      ) : null}

      {items.length === 0 ? (
        <EmptyState
          title="No notifications yet."
          description="Ingestion updates, assignment requests, and policy changes will appear here."
          icon={Bell}
        />
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-line">
            {items.map((item) => {
              const unread = !item.readAt;
              const Icon = TYPE_ICONS[item.type] ?? Bell;
              const createdAt = formatDateTime(item.createdAt);

              return (
                <li key={item.id} className={cn("px-5 py-4", unread ? "bg-brand/5" : undefined)}>
                  <div className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "mt-0.5 inline-flex size-9 shrink-0 items-center justify-center rounded-full border",
                        unread
                          ? "border-brand/30 bg-brand/10 text-brand dark:border-support/35 dark:bg-support/15 dark:text-support"
                          : "border-line bg-surface-2 text-muted",
                      )}
                    >
                      <Icon size={16} weight="bold" />
                    </span>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={notificationTypeTone(item.type)}>
                          {notificationTypeLabel(item.type)}
                        </Badge>
                        {unread ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-[0.12em] text-brand dark:text-support">
                            <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
                            unread
                          </span>
                        ) : null}
                      </div>

                      <p
                        className={cn(
                          "text-sm leading-snug",
                          unread ? "font-semibold text-fg" : "font-medium text-fg",
                        )}
                      >
                        {item.title}
                      </p>
                      <p className="text-sm leading-relaxed text-muted">{item.body}</p>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <time
                          dateTime={item.createdAt}
                          title={createdAt}
                          className="font-mono text-[11px] text-muted"
                        >
                          {relativeTime(item.createdAt)}
                        </time>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {unread ? (
                            <Button
                              variant="ghost"
                              size="sm"
                              pending={pendingId === item.id}
                              pendingLabel="Marking..."
                              onClick={() => void markRead(item.id)}
                              className="h-9 px-2.5 text-xs"
                              aria-label={`Mark "${item.title}" as read`}
                            >
                              <Check size={13} weight="bold" aria-hidden="true" />
                              Mark read
                            </Button>
                          ) : null}
                          {item.href ? (
                            <Link
                              href={item.href}
                              onClick={() => {
                                if (unread) {
                                  void markRead(item.id);
                                }
                              }}
                              className="inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-brand transition-colors hover:bg-surface-2 dark:text-support"
                            >
                              Open
                              <ArrowUpRight size={12} weight="bold" aria-hidden="true" />
                            </Link>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
