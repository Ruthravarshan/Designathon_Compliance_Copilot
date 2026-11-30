import "server-only";
import { db } from "@/server/db";

export type ChangeKind =
  "INGESTION" | "REVISION" | "REVIEW" | "WATCH" | "POLICY" | "MEMBER" | "OTHER";

export interface ChangeEvent {
  id: string;
  kind: ChangeKind;
  title: string;
  detail: string;
  href: string | null;
  actor: string | null;
  at: string;
}

const AUDIT_LABELS: Record<string, { title: string; kind: ChangeKind }> = {
  "document.ingested": { title: "Circular ingested", kind: "INGESTION" },
  "document.storage_synced": { title: "Document synced from storage", kind: "INGESTION" },
  "document.revision_detected": { title: "Revision detected", kind: "REVISION" },
  "watch.document_ingested": { title: "Watchdog ingested a circular", kind: "INGESTION" },
  "watch.direct_ingest": { title: "Circular ingested from a source", kind: "INGESTION" },
  "watch.run": { title: "Regulatory watch run", kind: "WATCH" },
  "finding.reviewed": { title: "Finding reviewed", kind: "REVIEW" },
  "finding.tasks_allocated": { title: "Tasks allocated", kind: "REVIEW" },
  "policy.compliance_check": { title: "Policy compliance check", kind: "POLICY" },
  "member.role_changed": { title: "Member role changed", kind: "MEMBER" },
  "member.removed": { title: "Member removed", kind: "MEMBER" },
  "member.invited": { title: "Member invited", kind: "MEMBER" },
  "data.scanned": { title: "Dataset scanned", kind: "OTHER" },
  "export.findings_csv": { title: "Findings exported", kind: "OTHER" },
  "storage.connection.update": { title: "Storage connection updated", kind: "OTHER" },
  "storage.connection.delete": { title: "Storage connection removed", kind: "OTHER" },
  "storage.connection.test": { title: "Storage connection tested", kind: "OTHER" },
  "integration.gmail_connected": { title: "Gmail connected", kind: "MEMBER" },
  "integration.gmail_disconnected": { title: "Gmail disconnected", kind: "MEMBER" },
  "auth.signed_in": { title: "Signed in", kind: "OTHER" },
  "auth.signed_out": { title: "Signed out", kind: "OTHER" },
};

function humanize(action: string): { title: string; kind: ChangeKind } {
  const known = AUDIT_LABELS[action];
  if (known) {
    return known;
  }
  const title = action
    .split(/[._]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  const kind: ChangeKind = action.startsWith("watch.")
    ? "WATCH"
    : action.startsWith("policy.")
      ? "POLICY"
      : action.startsWith("member.")
        ? "MEMBER"
        : action.startsWith("document.")
          ? "INGESTION"
          : action.startsWith("finding.")
            ? "REVIEW"
            : "OTHER";
  return { title: title || action, kind };
}

function entityHref(entity: string, entityId: string | null): string | null {
  if (!entityId) {
    return null;
  }
  switch (entity) {
    case "RegulatoryDocument":
      return `/app/circulars/${entityId}`;
    case "Finding":
      return `/app/findings/${entityId}`;
    case "InternalPolicy":
      return `/app/policies/${entityId}`;
    case "WatchRun":
      return "/app/watch";
    default:
      return null;
  }
}

function summarizeMetadata(metadata: unknown): string {
  if (metadata === null || metadata === undefined || typeof metadata !== "object") {
    return "";
  }
  if (Array.isArray(metadata)) {
    return "";
  }
  return Object.entries(metadata as Record<string, unknown>)
    .filter(([, value]) => value === null || ["string", "number", "boolean"].includes(typeof value))
    .slice(0, 3)
    .map(([key, value]) => `${key}: ${value === null ? "—" : String(value)}`)
    .join(" · ");
}

function truncate(value: string, max = 220): string {
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

export async function listChangeHistory(workspaceId: string, limit = 60): Promise<ChangeEvent[]> {
  const take = Math.max(1, Math.min(limit, 200));

  const [audit, revisions, reviews, watches, checks] = await Promise.all([
    db.auditLog.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true,
        action: true,
        entity: true,
        entityId: true,
        metadata: true,
        createdAt: true,
        actor: { select: { name: true } },
      },
    }),
    db.regulatoryRevision.findMany({
      where: { workspaceId },
      orderBy: { detectedAt: "desc" },
      take: 25,
      select: {
        id: true,
        summary: true,
        detectedAt: true,
        document: { select: { id: true, reference: true } },
      },
    }),
    db.reviewEvent.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 25,
      select: {
        id: true,
        action: true,
        actorName: true,
        comments: true,
        createdAt: true,
        finding: {
          select: { id: true, taskTitle: true, document: { select: { reference: true } } },
        },
      },
    }),
    db.watchRun.findMany({
      where: { workspaceId },
      orderBy: { startedAt: "desc" },
      take: 15,
      select: {
        id: true,
        trigger: true,
        status: true,
        ingested: true,
        revisions: true,
        newFindings: true,
        startedAt: true,
      },
    }),
    db.policyCheck.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: {
        id: true,
        result: true,
        summary: true,
        actorName: true,
        createdAt: true,
        policy: { select: { id: true, code: true } },
      },
    }),
  ]);

  const events: ChangeEvent[] = [];

  for (const entry of audit) {
    const label = humanize(entry.action);
    events.push({
      id: `audit:${entry.id}`,
      kind: label.kind,
      title: label.title,
      detail: summarizeMetadata(entry.metadata) || entry.entity,
      href: entityHref(entry.entity, entry.entityId),
      actor: entry.actor?.name ?? null,
      at: entry.createdAt.toISOString(),
    });
  }

  for (const revision of revisions) {
    events.push({
      id: `revision:${revision.id}`,
      kind: "REVISION",
      title: `Revision detected: ${revision.document.reference}`,
      detail: truncate(revision.summary),
      href: `/app/circulars/${revision.document.id}`,
      actor: null,
      at: revision.detectedAt.toISOString(),
    });
  }

  for (const review of reviews) {
    const reference = review.finding.document.reference;
    events.push({
      id: `review:${review.id}`,
      kind: "REVIEW",
      title: `${reference} — ${review.action.replace(/_/g, " ").toLowerCase()}`,
      detail: truncate(review.comments || review.finding.taskTitle || "Review decision recorded."),
      href: `/app/findings/${review.finding.id}`,
      actor: review.actorName,
      at: review.createdAt.toISOString(),
    });
  }

  for (const run of watches) {
    events.push({
      id: `watch:${run.id}`,
      kind: "WATCH",
      title: `Watch run ${run.status.toLowerCase()} (${run.trigger.toLowerCase()})`,
      detail: `${run.ingested} ingested · ${run.revisions} revisions · ${run.newFindings} new findings`,
      href: "/app/watch",
      actor: null,
      at: run.startedAt.toISOString(),
    });
  }

  for (const check of checks) {
    events.push({
      id: `policy:${check.id}`,
      kind: "POLICY",
      title: `${check.policy.code} check — ${check.result.replace(/_/g, " ").toLowerCase()}`,
      detail: truncate(check.summary),
      href: `/app/policies/${check.policy.id}`,
      actor: check.actorName,
      at: check.createdAt.toISOString(),
    });
  }

  return events
    .sort((left, right) => (left.at < right.at ? 1 : left.at > right.at ? -1 : 0))
    .slice(0, take);
}
