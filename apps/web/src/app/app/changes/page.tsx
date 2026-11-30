import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowsClockwise,
  BellSimple,
  CheckCircle,
  ClockCounterClockwise,
  FileArrowUp,
  ShieldCheck,
  UsersThree,
} from "@phosphor-icons/react/dist/ssr";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { UnauthorizedState } from "@/components/unauthorized-state";
import { formatDateTime } from "@/lib/format";
import { actorCan, getActor } from "@/server/auth/actor";
import { listChangeHistory, type ChangeKind } from "@/server/history/service";

export const metadata: Metadata = { title: "Change history" };

const KIND_META: Record<
  ChangeKind,
  {
    label: string;
    tone: "brand" | "outline" | "accent" | "danger";
    Icon: typeof ClockCounterClockwise;
  }
> = {
  INGESTION: { label: "Ingestion", tone: "brand", Icon: FileArrowUp },
  REVISION: { label: "Revision", tone: "accent", Icon: ArrowsClockwise },
  REVIEW: { label: "Review", tone: "outline", Icon: CheckCircle },
  WATCH: { label: "Watch", tone: "brand", Icon: BellSimple },
  POLICY: { label: "Policy", tone: "outline", Icon: ShieldCheck },
  MEMBER: { label: "Team", tone: "outline", Icon: UsersThree },
  OTHER: { label: "System", tone: "outline", Icon: ClockCounterClockwise },
};

export default async function ChangeHistoryPage() {
  const actor = await getActor();
  if (!actor) {
    redirect("/signin");
  }
  if (!actorCan(actor, "audit:read")) {
    return (
      <UnauthorizedState
        title="Change history is restricted."
        body="Only owners and admins can read the workspace change history. Your own notifications and finding review history remain visible to you."
        signedInAs={`${actor.name} · ${actor.role}`}
      />
    );
  }

  const events = await listChangeHistory(actor.workspaceId, 80);

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
            Governance / Change history
          </p>
          <h1 className="mt-2 text-3xl font-medium tracking-[-0.03em] sm:text-4xl">
            Change history
          </h1>
          <p className="mt-2 max-w-[70ch] text-sm leading-relaxed text-muted">
            One timeline for everything that moved: ingests, revisions, review decisions, watch
            runs, policy checks, and team changes. Audit rows are append-only; this view only reads
            them.
          </p>
        </div>
        <Link
          href="/app/audit"
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-medium text-fg transition-colors hover:border-muted/60 hover:bg-surface-2"
        >
          Open the full audit trail
        </Link>
      </header>

      {events.length === 0 ? (
        <Card className="px-6 py-16 text-center">
          <ClockCounterClockwise
            size={30}
            weight="bold"
            aria-hidden="true"
            className="mx-auto text-brand dark:text-support"
          />
          <h2 className="mt-4 text-lg font-medium">Nothing has changed yet.</h2>
          <p className="mt-2 text-sm text-muted">
            Ingest a circular, run the regulatory watch, or review a finding to start the timeline.
          </p>
        </Card>
      ) : (
        <ol className="space-y-2.5">
          {events.map((event) => {
            const meta = KIND_META[event.kind];
            const Icon = meta.Icon;
            return (
              <li key={event.id}>
                <Card className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2 text-brand dark:text-support">
                      <Icon size={16} weight="bold" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone={meta.tone}>{meta.label}</Badge>
                        {event.href ? (
                          <Link
                            href={event.href}
                            className="text-sm font-medium text-fg underline-offset-4 hover:underline"
                          >
                            {event.title}
                          </Link>
                        ) : (
                          <span className="text-sm font-medium text-fg">{event.title}</span>
                        )}
                      </div>
                      {event.detail ? (
                        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">
                          {event.detail}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 pl-11 text-xs text-muted sm:pl-0">
                    {event.actor ? <span className="truncate">{event.actor}</span> : null}
                    <time dateTime={event.at}>{formatDateTime(event.at)}</time>
                  </div>
                </Card>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
