import "server-only";
import { createHash } from "node:crypto";
import { Prisma, type Role } from "@prisma/client";
import { env } from "@/lib/env";
import { AppError, ERROR_CODES } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { analyzeClause } from "@/lib/compliance/pipeline";
import { findingSignature, isReviewableFinding } from "@/lib/compliance/dedupe";
import { parseDocumentText } from "@/lib/compliance/parse";
import {
  answerFromPassages,
  citationFromSource,
  fusePassages,
  type QaAnswer,
  type QaSource,
  type VectorHit,
} from "@/lib/compliance/qa";
import { verifyGroundedAnswer } from "@/lib/compliance/qa-grounding";
import { diffWords, type DiffToken } from "@/lib/compliance/redline";
import { scanField, type DataFieldInput, type ScanResult } from "@/lib/compliance/data-scan";
import type {
  ComplianceRecord,
  RegulatorKey,
  Severity,
  SourceClause,
} from "@/lib/compliance/types";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import type { Actor } from "@/server/auth/actor";
import { assertCanAssignRole, assertCanRemoveMember } from "@/server/auth/rbac";
import { enqueueEmail } from "@/server/email/service";
import { embedTexts, isEmbeddingConfigured } from "@/server/llm/embeddings";
import { answerWithGrounding, assistantModel, isGeminiConfigured } from "@/server/llm/qa";
import { createNotification } from "@/server/notifications/service";
import { notifyReviewDecision } from "@/server/notifications/events";
import { indexDocument, type IndexDocumentResult } from "@/server/search/indexer";
import { searchClauseVectors } from "@/server/search/vector";
import {
  allocateFindings,
  type AllocationMode,
  type AllocationMember,
} from "@/server/compliance/allocation";
import { archiveDocumentFile, type DocumentStoragePointer } from "@/server/compliance/files";

// A 600-clause regulator PDF is hundreds of sequential writes; Prisma's 5s
// default aborts real documents, so the ingest unit gets its own budget.
const INGEST_TRANSACTION = { maxWait: 30_000, timeout: 300_000 } as const;

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * The redline's `after` text is `CODE §section — wording`. The policy body is
 * the part after the separator; the prefix is display context for the reviewer.
 */
function policyBodyFromRedline(redlineAfter: string): string {
  const separator = redlineAfter.indexOf(" — ");
  return (separator >= 0 ? redlineAfter.slice(separator + 3) : redlineAfter).trim();
}

function nextPolicyVersion(version: string): string {
  const match = /^(v?)(\d+)\.(\d+)(?:\.(\d+))?$/.exec(version.trim());
  if (!match) {
    return `${version}.1`;
  }
  const [, prefix, major, minor, patch] = match;
  return patch === undefined
    ? `${prefix}${major}.${Number(minor) + 1}`
    : `${prefix}${major}.${minor}.${Number(patch) + 1}`;
}

function notFound(what: string): never {
  throw new AppError(ERROR_CODES.NOT_FOUND, `${what} not found.`);
}

export interface DashboardData {
  documentCount: number;
  clauseCount: number;
  findings: {
    total: number;
    pending: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    approved: number;
    rejected: number;
  };
  scans: { total: number; critical: number; high: number; unconsented: number };
  documents: Array<{
    id: string;
    title: string;
    reference: string;
    regulator: RegulatorKey;
    publishedAt: Date;
    clauseCount: number;
    findingCount: number;
  }>;
  urgent: Array<{
    id: string;
    severity: Severity;
    dueDate: Date;
    plainLanguage: string;
    documentReference: string;
    reviewStatus: string;
  }>;
}

export async function getDashboard(actor: Actor): Promise<DashboardData> {
  const [documentCount, clauseCount, findingGroups, scanGroups, documents, urgent] =
    await Promise.all([
      db.regulatoryDocument.count({ where: { workspaceId: actor.workspaceId } }),
      db.documentClause.count({ where: { workspaceId: actor.workspaceId } }),
      // Aggregate in the database; never load the whole finding/scan table into
      // memory just to count it on the dashboard's hot path.
      db.finding.groupBy({
        by: ["severity", "reviewStatus"],
        where: { workspaceId: actor.workspaceId },
        _count: { _all: true },
      }),
      db.dataFieldScan.groupBy({
        by: ["riskLevel", "consented"],
        where: { workspaceId: actor.workspaceId },
        _count: { _all: true },
      }),
      db.regulatoryDocument.findMany({
        where: { workspaceId: actor.workspaceId },
        orderBy: { publishedAt: "desc" },
        take: 5,
        select: {
          id: true,
          title: true,
          reference: true,
          regulator: true,
          publishedAt: true,
          _count: { select: { clauses: true, findings: true } },
        },
      }),
      db.finding.findMany({
        where: {
          workspaceId: actor.workspaceId,
          reviewStatus: "PENDING_REVIEW",
          severity: { in: ["CRITICAL", "HIGH"] },
        },
        orderBy: [{ severity: "asc" }, { dueDate: "asc" }],
        take: 5,
        include: {
          obligation: { select: { plainLanguage: true } },
          document: { select: { reference: true } },
        },
      }),
    ]);

  const findingSum = (predicate: (row: (typeof findingGroups)[number]) => boolean) =>
    findingGroups.reduce((total, row) => (predicate(row) ? total + row._count._all : total), 0);
  const scanSum = (predicate: (row: (typeof scanGroups)[number]) => boolean) =>
    scanGroups.reduce((total, row) => (predicate(row) ? total + row._count._all : total), 0);

  return {
    documentCount,
    clauseCount,
    findings: {
      total: findingSum(() => true),
      pending: findingSum((row) => row.reviewStatus === "PENDING_REVIEW"),
      critical: findingSum((row) => row.severity === "CRITICAL"),
      high: findingSum((row) => row.severity === "HIGH"),
      medium: findingSum((row) => row.severity === "MEDIUM"),
      low: findingSum((row) => row.severity === "LOW"),
      approved: findingSum(
        (row) => row.reviewStatus === "APPROVED" || row.reviewStatus === "APPROVED_WITH_EDITS",
      ),
      rejected: findingSum((row) => row.reviewStatus === "REJECTED"),
    },
    scans: {
      total: scanSum(() => true),
      critical: scanSum((row) => row.riskLevel === "CRITICAL"),
      high: scanSum((row) => row.riskLevel === "HIGH"),
      unconsented: scanSum((row) => !row.consented),
    },
    documents: documents.map((document) => ({
      id: document.id,
      title: document.title,
      reference: document.reference,
      regulator: document.regulator,
      publishedAt: document.publishedAt,
      clauseCount: document._count.clauses,
      findingCount: document._count.findings,
    })),
    urgent: urgent.map((finding) => ({
      id: finding.id,
      severity: finding.severity,
      dueDate: finding.dueDate,
      plainLanguage: finding.obligation.plainLanguage,
      documentReference: finding.document.reference,
      reviewStatus: finding.reviewStatus,
    })),
  };
}

export interface DocumentListItem {
  id: string;
  title: string;
  reference: string;
  regulator: RegulatorKey;
  summary: string;
  publishedAt: Date;
  effectiveAt: Date | null;
  status: string;
  clauseCount: number;
  findingCount: number;
  criticalCount: number;
}

export interface DocumentPage {
  items: DocumentListItem[];
  nextCursor: string | null;
}

/** Cursor-paginated circular list: bounded page, no nested row arrays, no N+1. */
export async function listDocuments(
  actor: Actor,
  options: { cursor?: string; limit?: number } = {},
): Promise<DocumentPage> {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 50);
  const documents = await db.regulatoryDocument.findMany({
    where: { workspaceId: actor.workspaceId },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(options.cursor ? { cursor: { id: options.cursor }, skip: 1 } : {}),
    select: {
      id: true,
      title: true,
      reference: true,
      regulator: true,
      summary: true,
      publishedAt: true,
      effectiveAt: true,
      status: true,
      _count: { select: { clauses: true, findings: true } },
    },
  });

  const hasMore = documents.length > limit;
  const page = hasMore ? documents.slice(0, limit) : documents;
  const last = page.at(-1);

  const criticalCounts = await db.finding.groupBy({
    by: ["documentId"],
    where: {
      workspaceId: actor.workspaceId,
      documentId: { in: page.map((document) => document.id) },
      severity: "CRITICAL",
    },
    _count: { _all: true },
  });
  const criticalByDocument = new Map(
    criticalCounts.map((row) => [row.documentId, row._count._all]),
  );

  return {
    items: page.map((document) => ({
      id: document.id,
      title: document.title,
      reference: document.reference,
      regulator: document.regulator,
      summary: document.summary,
      publishedAt: document.publishedAt,
      effectiveAt: document.effectiveAt,
      status: document.status,
      clauseCount: document._count.clauses,
      findingCount: document._count.findings,
      criticalCount: criticalByDocument.get(document.id) ?? 0,
    })),
    nextCursor: hasMore && last ? last.id : null,
  };
}

export interface DocumentClauseView {
  id: string;
  sectionLabel: string;
  heading: string | null;
  pageNumber: number;
  text: string;
  obligations: Array<{
    id: string;
    reference: string;
    plainLanguage: string;
    obligationType: string;
    sla: string | null;
    citationVerified: boolean;
    extractionConfidence: number;
    finding: {
      id: string;
      severity: Severity;
      status: string;
      reviewStatus: string;
      dueDate: Date;
      confidence: number;
    } | null;
  }>;
}

export interface DocumentDetail {
  id: string;
  title: string;
  reference: string;
  regulator: RegulatorKey;
  summary: string;
  sourceUrl: string;
  publishedAt: Date;
  effectiveAt: Date | null;
  status: string;
  pageCount: number;
  checksum: string;
  pdf: {
    available: boolean;
    filename: string | null;
    checksum: string | null;
    storageWebUrl: string | null;
  };
  indexStatus: "PENDING" | "READY" | "FAILED" | "SKIPPED";
  clauses: DocumentClauseView[];
}

export async function getDocument(actor: Actor, documentId: string): Promise<DocumentDetail> {
  const document = await db.regulatoryDocument.findFirst({
    where: { id: documentId, workspaceId: actor.workspaceId },
    include: {
      clauses: {
        orderBy: { orderIndex: "asc" },
        include: {
          obligations: {
            orderBy: { reference: "asc" },
            select: {
              id: true,
              reference: true,
              plainLanguage: true,
              obligationType: true,
              sla: true,
              citationVerified: true,
              extractionConfidence: true,
              finding: {
                select: {
                  id: true,
                  severity: true,
                  status: true,
                  reviewStatus: true,
                  dueDate: true,
                  confidence: true,
                },
              },
            },
          },
        },
      },
    },
  });

  if (!document) {
    notFound("Circular");
  }

  return {
    id: document.id,
    title: document.title,
    reference: document.reference,
    regulator: document.regulator,
    summary: document.summary,
    sourceUrl: document.sourceUrl,
    publishedAt: document.publishedAt,
    effectiveAt: document.effectiveAt,
    status: document.status,
    pageCount: document.pageCount,
    checksum: document.checksum,
    pdf: {
      available: Boolean(document.fileChecksum),
      filename: document.filename,
      checksum: document.fileChecksum,
      storageWebUrl: document.storageWebUrl,
    },
    indexStatus: document.indexStatus,
    clauses: document.clauses.map((clause) => ({
      id: clause.id,
      sectionLabel: clause.sectionLabel,
      heading: clause.heading,
      pageNumber: clause.pageNumber,
      text: clause.text,
      obligations: clause.obligations.map((obligation) => ({
        id: obligation.id,
        reference: obligation.reference,
        plainLanguage: obligation.plainLanguage,
        obligationType: obligation.obligationType,
        sla: obligation.sla,
        citationVerified: obligation.citationVerified,
        extractionConfidence: obligation.extractionConfidence,
        finding: obligation.finding,
      })),
    })),
  };
}

export interface FindingFilter {
  severity?: Severity;
  review?: "pending" | "approved" | "rejected";
  cursor?: string;
  take?: number;
}

function reviewStatusFilter(
  review: NonNullable<FindingFilter["review"]>,
): NonNullable<Prisma.FindingWhereInput["reviewStatus"]> {
  if (review === "pending") {
    return { equals: "PENDING_REVIEW" };
  }
  if (review === "approved") {
    return { in: ["APPROVED", "APPROVED_WITH_EDITS"] };
  }
  return { equals: "REJECTED" };
}

export interface FindingListItem {
  id: string;
  reference: string;
  plainLanguage: string;
  obligationType: string;
  severity: Severity;
  status: string;
  reviewStatus: string;
  dueDate: Date;
  confidence: number;
  policyCode: string | null;
  controlCode: string | null;
  documentReference: string;
}

export async function listFindings(
  actor: Actor,
  filter: FindingFilter = {},
): Promise<{ items: FindingListItem[]; nextCursor: string | null }> {
  const take = Math.min(Math.max(filter.take ?? 20, 1), 50);
  const rows = await db.finding.findMany({
    where: {
      workspaceId: actor.workspaceId,
      ...(filter.severity ? { severity: filter.severity } : {}),
      ...(filter.review ? { reviewStatus: reviewStatusFilter(filter.review) } : {}),
    },
    orderBy: [{ severity: "asc" }, { dueDate: "asc" }, { id: "asc" }],
    take: take + 1,
    ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
    include: {
      obligation: { select: { reference: true, plainLanguage: true, obligationType: true } },
      document: { select: { reference: true } },
      policy: { select: { code: true } },
      control: { select: { code: true } },
    },
  });

  const hasNext = rows.length > take;
  const items = (hasNext ? rows.slice(0, take) : rows).map((finding) => ({
    id: finding.id,
    reference: finding.obligation.reference,
    plainLanguage: finding.obligation.plainLanguage,
    obligationType: finding.obligation.obligationType,
    severity: finding.severity,
    status: finding.status,
    reviewStatus: finding.reviewStatus,
    dueDate: finding.dueDate,
    confidence: finding.confidence,
    policyCode: finding.policy?.code ?? null,
    controlCode: finding.control?.code ?? null,
    documentReference: finding.document.reference,
  }));

  return {
    items,
    nextCursor: hasNext ? (items[items.length - 1]?.id ?? null) : null,
  };
}

export interface FindingDetail {
  id: string;
  severity: Severity;
  status: string;
  gapDescription: string;
  severityRationale: string | null;
  citationVerified: boolean;
  extractionConfidence: number;
  mappingConfidence: number;
  confidence: number;
  dueDate: Date;
  redlineBefore: string;
  redlineAfter: string;
  approvedWording: string | null;
  taskTitle: string | null;
  taskAssignee: string | null;
  taskAssigneeEmail: string | null;
  taskDueDate: Date | null;
  reviewStatus: string;
  reviewerName: string | null;
  reviewedAt: Date | null;
  reviewComments: string | null;
  diff: DiffToken[];
  document: {
    id: string;
    title: string;
    reference: string;
    regulator: RegulatorKey;
    sourceUrl: string;
  };
  obligation: {
    reference: string;
    plainLanguage: string;
    actionRequired: string;
    applicableTo: string;
    obligationType: string;
    sla: string | null;
    requirement: unknown;
  };
  clause: { sectionLabel: string; heading: string | null; pageNumber: number; text: string };
  policy: { id: string; code: string; title: string; ownerName: string; section: string } | null;
  control: { code: string; title: string; ownerName: string; systemName: string | null } | null;
  reviews: Array<{
    id: string;
    actorName: string;
    actorRole: string;
    action: string;
    comments: string;
    createdAt: Date;
    approvedWording: string | null;
  }>;
}

function snapshotValue(value: Prisma.JsonValue, key: string): string | null {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const raw = value[key];
    return typeof raw === "string" ? raw : null;
  }
  return null;
}

export async function getFinding(actor: Actor, findingId: string): Promise<FindingDetail> {
  const finding = await db.finding.findFirst({
    where: { id: findingId, workspaceId: actor.workspaceId },
    include: {
      obligation: { include: { clause: true } },
      document: {
        select: { id: true, title: true, reference: true, regulator: true, sourceUrl: true },
      },
      policy: { select: { id: true, code: true, title: true, ownerName: true, section: true } },
      control: { select: { code: true, title: true, ownerName: true, systemName: true } },
      reviews: { orderBy: { createdAt: "desc" } },
    },
  });

  if (!finding) {
    notFound("Finding");
  }

  return {
    id: finding.id,
    severity: finding.severity,
    status: finding.status,
    gapDescription: finding.gapDescription,
    severityRationale: finding.severityRationale,
    citationVerified: finding.citationVerified,
    extractionConfidence: finding.extractionConfidence,
    mappingConfidence: finding.mappingConfidence,
    confidence: finding.confidence,
    dueDate: finding.dueDate,
    redlineBefore: finding.redlineBefore,
    redlineAfter: finding.redlineAfter,
    approvedWording: finding.approvedWording,
    taskTitle: finding.taskTitle,
    taskAssignee: finding.taskAssignee,
    taskAssigneeEmail: finding.taskAssigneeEmail,
    taskDueDate: finding.taskDueDate,
    reviewStatus: finding.reviewStatus,
    reviewerName: finding.reviewerName,
    reviewedAt: finding.reviewedAt,
    reviewComments: finding.reviewComments,
    diff: diffWords(finding.redlineBefore, finding.redlineAfter),
    document: finding.document,
    obligation: {
      reference: finding.obligation.reference,
      plainLanguage: finding.obligation.plainLanguage,
      actionRequired: finding.obligation.actionRequired,
      applicableTo: finding.obligation.applicableTo,
      obligationType: finding.obligation.obligationType,
      sla: finding.obligation.sla,
      requirement: finding.obligation.requirement,
    },
    clause: {
      sectionLabel: finding.obligation.clause.sectionLabel,
      heading: finding.obligation.clause.heading,
      pageNumber: finding.obligation.clause.pageNumber,
      text: finding.obligation.clause.text,
    },
    policy: finding.policy,
    control: finding.control,
    reviews: finding.reviews.map((review) => ({
      id: review.id,
      actorName: review.actorName,
      actorRole: review.actorRole,
      action: review.action,
      comments: review.comments,
      createdAt: review.createdAt,
      approvedWording: snapshotValue(review.updated, "approvedWording"),
    })),
  };
}

export type ReviewActionInput = "APPROVED" | "APPROVED_WITH_EDITS" | "REJECTED";

export interface ReviewFindingInput {
  action: ReviewActionInput;
  comments: string;
  approvedWording?: string;
}

export interface ReviewFindingResult {
  id: string;
  reviewStatus: string;
  emailQueued: boolean;
}

export async function reviewFinding(
  actor: Actor,
  findingId: string,
  input: ReviewFindingInput,
): Promise<ReviewFindingResult> {
  const existing = await db.finding.findFirst({
    where: { id: findingId, workspaceId: actor.workspaceId },
    include: {
      obligation: { select: { reference: true, plainLanguage: true } },
      document: { select: { reference: true } },
    },
  });

  if (!existing) {
    notFound("Finding");
  }

  if (existing.reviewStatus !== "PENDING_REVIEW") {
    throw new AppError(ERROR_CODES.CONFLICT, "This finding has already been reviewed.");
  }

  const comments = input.comments.trim();
  if (input.action === "REJECTED" && comments.length < 10) {
    throw new AppError(
      ERROR_CODES.BAD_REQUEST,
      "A rejection needs a reason of at least 10 characters.",
    );
  }

  let approvedWording: string | null = null;

  if (input.action === "APPROVED_WITH_EDITS") {
    const wording = input.approvedWording?.trim() ?? "";
    if (wording.length < 12) {
      throw new AppError(ERROR_CODES.BAD_REQUEST, "Edited wording must be at least 12 characters.");
    }
    if (wording.length > 2000) {
      throw new AppError(
        ERROR_CODES.BAD_REQUEST,
        "Edited wording must be 2000 characters or fewer.",
      );
    }
    approvedWording = wording;
  }

  const reviewedAt = new Date();
  const previous = {
    reviewStatus: existing.reviewStatus,
    approvedWording: existing.approvedWording,
  };
  const updated: Record<string, unknown> = {
    reviewStatus: input.action,
    approvedWording,
  };

  await db.$transaction(async (tx) => {
    // A human approval is the only path that writes the register. The applied
    // body is the edited wording, or the drafted redline for a plain approval.
    if (input.action !== "REJECTED" && existing.policyId) {
      const policy = await tx.internalPolicy.findFirst({
        where: { id: existing.policyId, workspaceId: actor.workspaceId },
      });
      const body = (approvedWording ?? policyBodyFromRedline(existing.redlineAfter)).trim();

      if (policy && body.length >= 12) {
        const toVersion = nextPolicyVersion(policy.version);
        await tx.internalPolicy.update({
          where: { id: policy.id },
          data: { text: body, version: toVersion, reviewedAt },
        });

        updated.policy = {
          code: policy.code,
          fromVersion: policy.version,
          toVersion,
        };

        await recordAudit(
          {
            workspaceId: actor.workspaceId,
            actorId: actor.userId,
            action: "policy.version_updated",
            entity: "InternalPolicy",
            entityId: policy.id,
            metadata: {
              findingId: existing.id,
              findingReference: existing.obligation.reference,
              code: policy.code,
              fromVersion: policy.version,
              toVersion,
              previousTextChecksum: createHash("sha256").update(policy.text).digest("hex"),
            },
          },
          tx,
        );
      }
    }

    await tx.finding.update({
      where: { id: existing.id },
      data: {
        reviewStatus: input.action,
        reviewerId: actor.userId,
        reviewerName: actor.name,
        reviewedAt,
        reviewComments: comments,
        approvedWording,
      },
    });

    await tx.reviewEvent.create({
      data: {
        workspaceId: actor.workspaceId,
        findingId: existing.id,
        actorId: actor.userId,
        actorName: actor.name,
        actorRole: actor.role,
        action: input.action,
        previous: previous as unknown as Prisma.InputJsonValue,
        updated: updated as unknown as Prisma.InputJsonValue,
        comments,
        createdAt: reviewedAt,
      },
    });

    await recordAudit(
      {
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        action: "finding.reviewed",
        entity: "Finding",
        entityId: existing.id,
        metadata: {
          decision: input.action,
          obligation: existing.obligation.reference,
          document: existing.document.reference,
        },
      },
      tx,
    );
  });

  await notifyReviewDecision({
    workspaceId: actor.workspaceId,
    actorUserId: actor.userId,
    findingId: existing.id,
    action: input.action,
    reference: existing.document.reference,
    title: existing.taskTitle ?? existing.gapDescription,
    assigneeEmail: existing.taskAssigneeEmail,
  });

  let emailQueued = false;

  if (
    (input.action === "APPROVED" || input.action === "APPROVED_WITH_EDITS") &&
    existing.taskAssigneeEmail
  ) {
    try {
      const assignee = await db.user.findFirst({
        where: {
          email: existing.taskAssigneeEmail,
          memberships: { some: { workspaceId: actor.workspaceId } },
        },
        select: { id: true },
      });

      await enqueueEmail({
        event: "finding.remediation_task",
        to: existing.taskAssigneeEmail,
        ...(assignee ? { userId: assignee.id } : {}),
        workspaceId: actor.workspaceId,
        idempotencyKey: `finding-task:${existing.id}`,
        payload: {
          assigneeName: existing.taskAssignee ?? "Control owner",
          workspaceName: actor.workspaceName,
          taskTitle: existing.taskTitle ?? `Remediate ${existing.obligation.reference}`,
          findingReference: existing.obligation.reference,
          dueDate: (existing.taskDueDate ?? existing.dueDate).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            timeZone: "UTC",
          }),
          reviewerName: actor.name,
          workspaceUrl: `${env.APP_URL}/app/findings/${existing.id}`,
          reviewApproved: true,
        },
      });
      emailQueued = true;
    } catch (error) {
      logger.error(
        {
          findingId: existing.id,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
        "remediation email enqueue failed",
      );
    }
  }

  return { id: existing.id, reviewStatus: input.action, emailQueued };
}

export interface IngestDocumentInput {
  regulator: RegulatorKey;
  title: string;
  reference: string;
  summary: string;
  sourceUrl: string;
  publishedAt: string;
  effectiveAt?: string;
  pageCount?: number;
  content: string;
  /** Pre-parsed clauses (fetched HTML/PDF) so real section labels and pages survive. */
  clauses?: SourceClause[];
  /** The real PDF: archived on the document and mirrored to primary storage. */
  file?: {
    bytes: Uint8Array;
    filename: string;
    contentType: string;
    /** Imported from a provider: the object already lives there. */
    storage?: DocumentStoragePointer;
  };
}

export interface IngestDocumentResult {
  id: string;
  reference: string;
  clauses: number;
  obligations: number;
  findings: number;
  storage: "MIRRORED" | "ARCHIVE_ONLY" | "NONE";
  index: IndexDocumentResult["status"];
}

export async function ingestDocument(
  actor: Actor,
  input: IngestDocumentInput,
): Promise<IngestDocumentResult> {
  const clauses =
    input.clauses && input.clauses.length > 0 ? input.clauses : parseDocumentText(input.content);
  if (clauses.length === 0) {
    throw new AppError(
      ERROR_CODES.BAD_REQUEST,
      "No citable clauses were found. Separate clauses with a blank line and keep each above 24 characters.",
    );
  }

  const duplicate = await db.regulatoryDocument.findFirst({
    where: { workspaceId: actor.workspaceId, reference: input.reference },
    select: { id: true },
  });

  if (duplicate) {
    throw new AppError(ERROR_CODES.CONFLICT, "A circular with this reference is already ingested.");
  }

  const publishedAt = new Date(input.publishedAt);
  const archivedFile = input.file
    ? await archiveDocumentFile({
        workspaceId: actor.workspaceId,
        bytes: input.file.bytes,
        filename: input.file.filename,
        contentType: input.file.contentType,
        regulator: input.regulator,
        reference: input.reference,
        publishedAt,
        ...(input.file.storage ? { existingStorage: input.file.storage } : {}),
      })
    : null;

  const [policies, controls] = await Promise.all([
    db.internalPolicy.findMany({ where: { workspaceId: actor.workspaceId } }),
    db.internalControl.findMany({ where: { workspaceId: actor.workspaceId } }),
  ]);

  const policyRecords: ComplianceRecord[] = policies.map((policy) => ({
    kind: "policy",
    code: policy.code,
    title: policy.title,
    section: policy.section,
    text: policy.text,
    tags: policy.tags,
    ownerName: policy.ownerName,
    ownerEmail: policy.ownerEmail,
    attributes: policy.attributes as Record<string, unknown>,
  }));

  const controlRecords: ComplianceRecord[] = controls.map((control) => ({
    kind: "control",
    code: control.code,
    title: control.title,
    section: "Control activity",
    text: control.description,
    tags: control.tags,
    ownerName: control.ownerName,
    ownerEmail: control.ownerEmail,
    attributes: control.attributes as Record<string, unknown>,
    ...(control.systemName ? { systemName: control.systemName } : {}),
  }));

  const policyByCode = new Map(policies.map((policy) => [policy.code, policy.id]));
  const controlByCode = new Map(controls.map((control) => [control.code, control.id]));
  const content = input.content.trim();
  const checksum = createHash("sha256").update(content).digest("hex");
  const now = new Date();
  const effectiveAt = input.effectiveAt ? new Date(input.effectiveAt) : null;

  let obligationCount = 0;
  let findingCount = 0;
  let skippedUnclassified = 0;
  let skippedDuplicates = 0;

  const documentId = await db.$transaction(async (tx) => {
    const document = await tx.regulatoryDocument.create({
      data: {
        workspaceId: actor.workspaceId,
        regulator: input.regulator,
        title: input.title,
        reference: input.reference,
        summary: input.summary,
        sourceUrl: input.sourceUrl,
        publishedAt,
        effectiveAt,
        status: "ANALYZED",
        content,
        pageCount: input.pageCount ?? 1,
        checksum,
        ...(archivedFile
          ? {
              filename: archivedFile.filename,
              fileContentType: archivedFile.contentType,
              fileChecksum: archivedFile.checksum,
              fileBytes: archivedFile.bytes,
              indexStatus: "PENDING" as const,
              ...(archivedFile.storage
                ? {
                    storageConnectionId: archivedFile.storage.connectionId,
                    storageItemId: archivedFile.storage.itemId,
                    storageWebUrl: archivedFile.storage.webUrl,
                    storagePath: archivedFile.storage.path,
                    ...(archivedFile.storage.modifiedAt
                      ? { storageModifiedAt: archivedFile.storage.modifiedAt }
                      : {}),
                  }
                : {}),
            }
          : {}),
      },
    });

    const seenSignatures = new Set<string>();

    for (const [index, clause] of clauses.entries()) {
      const clauseRow = await tx.documentClause.create({
        data: {
          workspaceId: actor.workspaceId,
          documentId: document.id,
          sectionLabel: clause.sectionLabel,
          heading: clause.heading ?? null,
          pageNumber: clause.pageNumber,
          orderIndex: index + 1,
          text: clause.text,
        },
      });

      const drafts = analyzeClause({
        document: {
          key: input.reference.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          regulator: input.regulator,
          reference: input.reference,
          effectiveAt,
        },
        clause,
        clauseOrder: index + 1,
        policies: policyRecords,
        controls: controlRecords,
        now,
      });

      for (const draft of drafts) {
        if (!isReviewableFinding(draft)) {
          skippedUnclassified += 1;
          continue;
        }

        const signature = findingSignature(draft);
        if (seenSignatures.has(signature)) {
          skippedDuplicates += 1;
          continue;
        }
        seenSignatures.add(signature);

        const obligation = await tx.obligation.create({
          data: {
            workspaceId: actor.workspaceId,
            documentId: document.id,
            clauseId: clauseRow.id,
            reference: draft.obligation.reference,
            plainLanguage: draft.obligation.plainLanguage,
            actionRequired: draft.obligation.actionRequired,
            applicableTo: draft.obligation.applicableTo,
            obligationType: draft.obligation.type,
            requirement: draft.obligation.requirement as unknown as Prisma.InputJsonValue,
            sla: draft.obligation.sla ?? null,
            effectiveDeadline: effectiveAt,
            extractionConfidence: draft.obligation.extractionConfidence,
            citationVerified: draft.obligation.citationVerified,
            criticNotes: draft.obligation.criticNotes,
          },
        });

        const policyCode = draft.mapping.policyCode;
        const controlCode = draft.mapping.controlCode;

        await tx.finding.create({
          data: {
            workspaceId: actor.workspaceId,
            obligationId: obligation.id,
            documentId: document.id,
            policyId: policyCode ? (policyByCode.get(policyCode) ?? null) : null,
            controlId: controlCode ? (controlByCode.get(controlCode) ?? null) : null,
            status: draft.finding.status,
            severity: draft.finding.severity,
            gapDescription: draft.finding.gapDescription,
            severityRationale: draft.finding.severityRationale,
            citationVerified: draft.finding.citationVerified,
            extractionConfidence: draft.finding.extractionConfidence,
            mappingConfidence: draft.finding.mappingConfidence,
            confidence: draft.finding.confidence,
            dueDate: draft.finding.dueDate,
            redlineBefore: draft.finding.redlineBefore,
            redlineAfter: draft.finding.redlineAfter,
            taskTitle: draft.finding.taskTitle,
            taskAssignee: draft.finding.taskAssignee,
            taskAssigneeEmail: draft.finding.taskAssigneeEmail,
            taskDueDate: draft.finding.taskDueDate,
            reviewStatus: draft.finding.reviewStatus,
          },
        });

        obligationCount += 1;
        findingCount += 1;
      }
    }

    await recordAudit(
      {
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        action: "document.ingested",
        entity: "RegulatoryDocument",
        entityId: document.id,
        metadata: {
          reference: input.reference,
          regulator: input.regulator,
          clauses: clauses.length,
          obligations: obligationCount,
          skippedUnclassified,
          skippedDuplicates,
        },
      },
      tx,
    );

    return document.id;
  }, INGEST_TRANSACTION);

  logger.info(
    { documentId, clauses: clauses.length, obligations: obligationCount },
    "circular ingested",
  );

  const index = await indexDocument({ workspaceId: actor.workspaceId, documentId });

  return {
    id: documentId,
    reference: input.reference,
    clauses: clauses.length,
    obligations: obligationCount,
    findings: findingCount,
    storage: archivedFile?.storage ? "MIRRORED" : archivedFile ? "ARCHIVE_ONLY" : "NONE",
    index: index.status,
  };
}

export async function askComplianceQuestion(actor: Actor, question: string): Promise<QaAnswer> {
  const [policies, controls, clauses] = await Promise.all([
    db.internalPolicy.findMany({
      where: { workspaceId: actor.workspaceId },
      select: { id: true, code: true, title: true, text: true },
      orderBy: { code: "asc" },
      take: 100,
    }),
    db.internalControl.findMany({
      where: { workspaceId: actor.workspaceId },
      select: { id: true, code: true, title: true, description: true },
      orderBy: { code: "asc" },
      take: 100,
    }),
    db.documentClause.findMany({
      where: { workspaceId: actor.workspaceId },
      select: {
        id: true,
        sectionLabel: true,
        heading: true,
        pageNumber: true,
        text: true,
        document: {
          select: {
            id: true,
            title: true,
            regulator: true,
            reference: true,
            sourceUrl: true,
            fileChecksum: true,
          },
        },
      },
      orderBy: [{ documentId: "asc" }, { orderIndex: "asc" }],
      take: 1_200,
    }),
  ]);

  const sources: QaSource[] = [
    ...policies.map((policy) => ({
      id: policy.id,
      label: `${policy.code} · ${policy.title}`,
      kind: "policy" as const,
      text: policy.text,
      workspaceUrl: `/app/policies/${policy.id}`,
    })),
    ...controls.map((control) => ({
      id: control.id,
      label: `${control.code} · ${control.title}`,
      kind: "control" as const,
      text: control.description,
      workspaceUrl: "/app/policies",
    })),
    ...clauses.map((clause) => ({
      id: clause.id,
      label: `${clause.document.regulator} ${clause.document.reference} · ${clause.sectionLabel}${
        clause.heading ? ` — ${clause.heading}` : ""
      }`,
      kind: "clause" as const,
      text: clause.text,
      documentId: clause.document.id,
      pageNumber: clause.pageNumber,
      webUrl: clause.document.sourceUrl,
      ...(clause.document.fileChecksum
        ? { pdfUrl: `/api/documents/${clause.document.id}/pdf` }
        : {}),
      workspaceUrl: `/app/circulars/${clause.document.id}`,
    })),
  ];

  // The raw question is never logged; a short hash is enough for correlation.
  const questionHash = createHash("sha256").update(question).digest("hex").slice(0, 12);
  const startedAt = Date.now();

  let vectorHits: VectorHit[] = [];
  if (isEmbeddingConfigured()) {
    try {
      const [queryVector] = await embedTexts([question], {
        taskType: "RETRIEVAL_QUERY",
        timeoutMs: 8_000,
      });
      if (queryVector) {
        vectorHits = await searchClauseVectors(actor.workspaceId, queryVector, 24);
      }
    } catch (error) {
      logger.warn(
        {
          questionHash,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
        "query embedding unavailable; using lexical retrieval",
      );
    }
  }

  const passages = fusePassages(question, sources, vectorHits);

  if (passages.length > 0 && isGeminiConfigured()) {
    const model = assistantModel();
    try {
      const result = await answerWithGrounding({
        question,
        model,
        passages: passages.map((passage) => ({
          id: passage.source.id,
          label: passage.source.label,
          text: passage.source.text,
        })),
      });
      const verified = verifyGroundedAnswer(
        result.candidate,
        passages.map((passage) => ({
          id: passage.source.id,
          label: passage.source.label,
          text: passage.source.text,
        })),
      );
      const sourceById = new Map(sources.map((source) => [source.id, source]));
      const citations = verified.citations.map((citation) => {
        const source = sourceById.get(citation.id);
        return source ? citationFromSource(source, citation.quote) : citation;
      });

      logger.info(
        {
          questionHash,
          mode: verified.matched ? "grounded" : "grounded_refusal",
          citations: citations.length,
          passages: passages.length,
          vectorHits: vectorHits.length,
          model: result.model,
          latencyMs: result.latencyMs,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
        },
        "assistant answered",
      );

      return {
        ...verified,
        citations,
        mode: "grounded",
        model: result.model,
        latencyMs: Math.max(0, Date.now() - startedAt),
      };
    } catch (error) {
      logger.warn(
        {
          questionHash,
          errorName: error instanceof Error ? error.name : "UnknownError",
          ...(error instanceof Error && "code" in error ? { code: String(error.code) } : {}),
        },
        "grounded answer unavailable; using retrieval fallback",
      );
    }
  }

  const fallback = answerFromPassages(question, passages);
  logger.info(
    {
      questionHash,
      mode: "retrieval",
      citations: fallback.citations.length,
      passages: passages.length,
      vectorHits: vectorHits.length,
      latencyMs: Math.max(0, Date.now() - startedAt),
    },
    "assistant answered",
  );

  return { ...fallback, mode: "retrieval", latencyMs: Math.max(0, Date.now() - startedAt) };
}

export interface DataScanView {
  id: string;
  datasetName: string;
  fieldName: string;
  dataCategory: string;
  sensitiveType: string | null;
  sampleMasked: string | null;
  encrypted: boolean;
  consented: boolean;
  riskLevel: Severity;
  finding: string;
  citation: string;
}

export interface DataScanSummary {
  total: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
  unconsented: number;
  unencrypted: number;
}

export interface DataScanPage {
  items: DataScanView[];
  summary: DataScanSummary;
}

export async function listDataScans(actor: Actor): Promise<DataScanPage> {
  const rows = await db.dataFieldScan.findMany({
    where: { workspaceId: actor.workspaceId },
    orderBy: [{ riskLevel: "asc" }, { datasetName: "asc" }, { fieldName: "asc" }],
    take: 200,
  });

  const items = rows.map((row) => ({
    id: row.id,
    datasetName: row.datasetName,
    fieldName: row.fieldName,
    dataCategory: row.dataCategory,
    sensitiveType: row.sensitiveType,
    sampleMasked: row.sampleMasked,
    encrypted: row.encrypted,
    consented: row.consented,
    riskLevel: row.riskLevel,
    finding: row.finding,
    citation: row.citation,
  }));

  return {
    items,
    summary: {
      total: items.length,
      critical: items.filter((item) => item.riskLevel === "CRITICAL").length,
      high: items.filter((item) => item.riskLevel === "HIGH").length,
      medium: items.filter((item) => item.riskLevel === "MEDIUM").length,
      low: items.filter((item) => item.riskLevel === "LOW").length,
      unconsented: items.filter((item) => !item.consented).length,
      unencrypted: items.filter((item) => !item.encrypted).length,
    },
  };
}

export async function createDataScan(
  actor: Actor,
  input: DataFieldInput,
): Promise<{ result: ScanResult; created: boolean }> {
  const existing = await db.dataFieldScan.findUnique({
    where: {
      workspaceId_datasetName_fieldName: {
        workspaceId: actor.workspaceId,
        datasetName: input.datasetName,
        fieldName: input.fieldName,
      },
    },
    select: { id: true },
  });

  const result = scanField(input);

  await db.dataFieldScan.upsert({
    where: {
      workspaceId_datasetName_fieldName: {
        workspaceId: actor.workspaceId,
        datasetName: input.datasetName,
        fieldName: input.fieldName,
      },
    },
    update: {
      dataCategory: result.dataCategory,
      sensitiveType: result.sensitiveType ?? null,
      sampleMasked: result.sampleMasked,
      encrypted: result.encrypted,
      consented: result.consented,
      riskLevel: result.riskLevel,
      finding: result.finding,
      citation: result.citation,
    },
    create: {
      workspaceId: actor.workspaceId,
      datasetName: result.datasetName,
      fieldName: result.fieldName,
      dataCategory: result.dataCategory,
      sensitiveType: result.sensitiveType ?? null,
      sampleMasked: result.sampleMasked,
      encrypted: result.encrypted,
      consented: result.consented,
      riskLevel: result.riskLevel,
      finding: result.finding,
      citation: result.citation,
    },
  });

  await recordAudit({
    workspaceId: actor.workspaceId,
    actorId: actor.userId,
    action: "data.scanned",
    entity: "DataFieldScan",
    metadata: {
      dataset: input.datasetName,
      field: input.fieldName,
      risk: result.riskLevel,
    },
  });

  return { result, created: !existing };
}

export interface AuditEntry {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  actorName: string | null;
  metadata: unknown;
  createdAt: Date;
}

export async function listAuditLog(actor: Actor, take = 60): Promise<AuditEntry[]> {
  const rows = await db.auditLog.findMany({
    where: { workspaceId: actor.workspaceId },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(take, 1), 100),
    include: { actor: { select: { name: true, email: true } } },
  });

  return rows.map((row) => ({
    id: row.id,
    action: row.action,
    entity: row.entity,
    entityId: row.entityId,
    actorName: row.actor?.name ?? row.actor?.email ?? null,
    metadata: row.metadata,
    createdAt: row.createdAt,
  }));
}

export function confidenceBreakdown(finding: {
  extractionConfidence: number;
  mappingConfidence: number;
  citationVerified: boolean;
  confidence: number;
}): Array<{ label: string; value: number; weight: string }> {
  const citation = finding.citationVerified ? 0.4 : 0;
  const mapping = 0.35 * finding.mappingConfidence;
  const ruleCertainty = Math.min(
    1,
    Math.max(0, round((finding.confidence - citation - mapping) / 0.25)),
  );

  return [
    { label: "Citation verified", value: finding.citationVerified ? 1 : 0, weight: "40%" },
    { label: "Policy mapping", value: finding.mappingConfidence, weight: "35%" },
    { label: "Gap rule certainty", value: ruleCertainty, weight: "25%" },
  ];
}

// ---------------------------------------------------------------------------
// Workspace members
// ---------------------------------------------------------------------------

export interface WorkspaceMemberSummary {
  membershipId: string;
  userId: string;
  name: string;
  email: string;
  role: Role;
  joinedAt: Date;
  /** Findings already carrying a remediation task for this member's address. */
  openTasks: number;
}

async function openTaskCountsByEmail(workspaceId: string): Promise<Map<string, number>> {
  const rows = await db.finding.groupBy({
    by: ["taskAssigneeEmail"],
    where: { workspaceId, taskAssigneeEmail: { not: null } },
    _count: { _all: true },
  });

  const counts = new Map<string, number>();
  for (const row of rows) {
    if (row.taskAssigneeEmail) {
      counts.set(row.taskAssigneeEmail.toLowerCase(), row._count._all);
    }
  }
  return counts;
}

export async function listWorkspaceMembers(actor: Actor): Promise<WorkspaceMemberSummary[]> {
  const [memberships, loads] = await Promise.all([
    db.membership.findMany({
      where: { workspaceId: actor.workspaceId },
      select: {
        id: true,
        userId: true,
        role: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
      orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    }),
    openTaskCountsByEmail(actor.workspaceId),
  ]);

  return memberships.map((membership) => ({
    membershipId: membership.id,
    userId: membership.userId,
    name: membership.user.name ?? membership.user.email,
    email: membership.user.email,
    role: membership.role,
    joinedAt: membership.createdAt,
    openTasks: loads.get(membership.user.email.toLowerCase()) ?? 0,
  }));
}

async function findMemberOrThrow(actor: Actor, membershipId: string) {
  const target = await db.membership.findFirst({
    where: { id: membershipId, workspaceId: actor.workspaceId },
    select: {
      id: true,
      userId: true,
      role: true,
      user: { select: { email: true } },
    },
  });

  if (!target) {
    notFound("Member");
  }

  return target;
}

function assertNotSelf(actor: Actor, targetUserId: string, action: string): void {
  if (actor.userId === targetUserId) {
    // Self-service role changes would invalidate the caller's own session
    // mid-request; another owner or admin must make the change instead.
    throw new AppError(ERROR_CODES.FORBIDDEN, `You cannot ${action} your own membership.`);
  }
}

async function enqueueMemberEmail(
  actor: Actor,
  userId: string,
  email: string,
  event: "member.role_changed" | "member.removed",
  role?: Role,
): Promise<void> {
  try {
    if (event === "member.role_changed" && role) {
      await enqueueEmail({
        event,
        to: email,
        userId,
        workspaceId: actor.workspaceId,
        payload: {
          workspaceName: actor.workspaceName,
          role,
          changedByName: actor.name,
          workspaceUrl: `${env.APP_URL}/app`,
        },
      });
      return;
    }

    await enqueueEmail({
      event: "member.removed",
      to: email,
      userId,
      workspaceId: actor.workspaceId,
      payload: { workspaceName: actor.workspaceName, removedByName: actor.name },
    });
  } catch (error) {
    // The role change already committed; a mail outage must not roll it back.
    logger.warn(
      { event, userId, errorName: error instanceof Error ? error.name : "UnknownError" },
      "member email enqueue failed",
    );
  }
}

export interface MemberMutationResult {
  userId: string;
  role: Role | null;
}

export async function updateMemberRole(
  actor: Actor,
  membershipId: string,
  nextRole: Role,
): Promise<MemberMutationResult> {
  const target = await findMemberOrThrow(actor, membershipId);
  assertNotSelf(actor, target.userId, "change the role of");

  // Two checks: the actor may touch this member's current role, and may grant
  // the requested role. Together they block an admin escalating anyone (or
  // themselves) to ADMIN or OWNER.
  assertCanAssignRole(actor.role, target.role);
  assertCanAssignRole(actor.role, nextRole);

  if (target.role === nextRole) {
    return { userId: target.userId, role: target.role };
  }

  const ownerCount = await db.membership.count({
    where: { workspaceId: actor.workspaceId, role: "OWNER" },
  });

  if (target.role === "OWNER" && ownerCount <= 1) {
    throw new AppError(ERROR_CODES.CONFLICT, "A workspace must keep at least one owner.");
  }

  await db.$transaction(async (tx) => {
    await tx.membership.update({ where: { id: target.id }, data: { role: nextRole } });
    // Bump the version so cookies minted under the old role stop working.
    await tx.user.update({
      where: { id: target.userId },
      data: { sessionVersion: { increment: 1 } },
    });
    await recordAudit(
      {
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        action: "member.role_changed",
        entity: "Membership",
        entityId: target.id,
        metadata: {
          userId: target.userId,
          email: target.user.email,
          from: target.role,
          to: nextRole,
        },
      },
      tx,
    );
  });

  await createNotification({
    workspaceId: actor.workspaceId,
    userId: target.userId,
    type: "MEMBER",
    title: "Your workspace role changed",
    body: `${actor.name} changed your role from ${target.role} to ${nextRole} in ${actor.workspaceName}.`,
    href: "/app/settings/members",
  }).catch(() => null);

  await enqueueMemberEmail(
    actor,
    target.userId,
    target.user.email,
    "member.role_changed",
    nextRole,
  );

  return { userId: target.userId, role: nextRole };
}

export async function removeMember(
  actor: Actor,
  membershipId: string,
): Promise<{ userId: string }> {
  const target = await findMemberOrThrow(actor, membershipId);
  assertNotSelf(actor, target.userId, "remove");

  const ownerCount = await db.membership.count({
    where: { workspaceId: actor.workspaceId, role: "OWNER" },
  });
  assertCanRemoveMember(actor.role, target.role, ownerCount);

  await db.$transaction(async (tx) => {
    await tx.membership.delete({ where: { id: target.id } });
    await tx.user.update({
      where: { id: target.userId },
      data: { sessionVersion: { increment: 1 } },
    });
    await recordAudit(
      {
        workspaceId: actor.workspaceId,
        actorId: actor.userId,
        action: "member.removed",
        entity: "Membership",
        entityId: target.id,
        metadata: { userId: target.userId, email: target.user.email, role: target.role },
      },
      tx,
    );
  });

  await createNotification({
    workspaceId: actor.workspaceId,
    userId: target.userId,
    type: "MEMBER",
    title: "Workspace access removed",
    body: `${actor.name} removed you from ${actor.workspaceName}.`,
  }).catch(() => null);

  await enqueueMemberEmail(actor, target.userId, target.user.email, "member.removed");

  return { userId: target.userId };
}

// ---------------------------------------------------------------------------
// Finding task allocation
// ---------------------------------------------------------------------------

/** Bound the write fan-out (and the email side effects) of one allocation. */
const ALLOCATION_BATCH_LIMIT = 100;

export interface AllocateFindingTasksInput {
  mode: AllocationMode;
  reassign: boolean;
  findingIds?: readonly string[];
}

export interface AllocateTaskGroup {
  userId: string;
  name: string;
  email: string;
  count: number;
}

export interface AllocateFindingTasksResult {
  mode: AllocationMode;
  allocated: number;
  skipped: number;
  byAssignee: AllocateTaskGroup[];
}

function taskTitleFor(finding: {
  taskTitle: string | null;
  obligation: { plainLanguage: string; reference: string };
}): string {
  const title = finding.taskTitle?.trim() || finding.obligation.plainLanguage.trim();
  return (title || `Remediate ${finding.obligation.reference}`).slice(0, 140);
}

function formatDueDate(value: Date): string {
  return value.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export async function allocateFindingTasks(
  actor: Actor,
  input: AllocateFindingTasksInput,
): Promise<AllocateFindingTasksResult> {
  // Allocation policy: only findings that can carry a remediation task are
  // eligible — approved redlines (APPROVED / APPROVED_WITH_EDITS) and pending
  // findings whose drafted task title already exists. Rejected and
  // not-required rows never get an assignee.
  const requestedIds = input.findingIds ? [...new Set(input.findingIds)] : [];

  const findings = await db.finding.findMany({
    where: {
      workspaceId: actor.workspaceId,
      ...(requestedIds.length > 0 ? { id: { in: requestedIds } } : {}),
      OR: [
        { reviewStatus: { in: ["APPROVED", "APPROVED_WITH_EDITS"] } },
        { reviewStatus: "PENDING_REVIEW", taskTitle: { not: null } },
      ],
    },
    orderBy: [{ severity: "asc" }, { dueDate: "asc" }, { id: "asc" }],
    take: ALLOCATION_BATCH_LIMIT + 1,
    select: {
      id: true,
      severity: true,
      dueDate: true,
      taskTitle: true,
      taskAssigneeEmail: true,
      obligation: { select: { reference: true, plainLanguage: true } },
    },
  });

  const overflow = Math.max(0, findings.length - ALLOCATION_BATCH_LIMIT);
  const batch = findings.slice(0, ALLOCATION_BATCH_LIMIT);
  const foundIds = new Set(findings.map((finding) => finding.id));
  const missing = requestedIds.filter((id) => !foundIds.has(id)).length;

  const [memberships, loads] = await Promise.all([
    db.membership.findMany({
      where: { workspaceId: actor.workspaceId },
      select: {
        userId: true,
        role: true,
        user: { select: { name: true, email: true } },
      },
      orderBy: [{ createdAt: "asc" }, { userId: "asc" }],
    }),
    openTaskCountsByEmail(actor.workspaceId),
  ]);

  const memberEmails = new Set(
    memberships.map((membership) => membership.user.email.toLowerCase()),
  );
  // Only an owner who can act in this workspace counts as assigned. Placeholder
  // or external owner addresses (for example `compliance@hexa.example`) cannot
  // sign in here, so those findings stay eligible without a manual reassign.
  const allocatable = batch.filter(
    (finding) =>
      input.reassign ||
      !finding.taskAssigneeEmail ||
      !memberEmails.has(finding.taskAssigneeEmail.toLowerCase()),
  );
  const skipped = overflow + (batch.length - allocatable.length) + missing;

  if (allocatable.length === 0) {
    return { mode: input.mode, allocated: 0, skipped, byAssignee: [] };
  }

  if (memberships.length === 0) {
    throw new AppError(
      ERROR_CODES.CONFLICT,
      "Invite a workspace member before allocating remediation tasks.",
    );
  }

  const members: AllocationMember[] = memberships.map((membership) => ({
    userId: membership.userId,
    name: membership.user.name ?? membership.user.email,
    email: membership.user.email,
    role: membership.role,
    openTasks: loads.get(membership.user.email.toLowerCase()) ?? 0,
  }));

  const assignments = allocateFindings({
    members,
    findings: allocatable.map((finding) => ({
      id: finding.id,
      title: taskTitleFor(finding),
      severity: finding.severity,
      dueDate: finding.dueDate,
    })),
    mode: input.mode,
  });

  if (assignments.length === 0) {
    return { mode: input.mode, allocated: 0, skipped, byAssignee: [] };
  }

  const byFindingId = new Map(allocatable.map((finding) => [finding.id, finding]));

  await db.$transaction(
    async (tx) => {
      for (const assignment of assignments) {
        const finding = byFindingId.get(assignment.findingId);
        await tx.finding.updateMany({
          where: { id: assignment.findingId, workspaceId: actor.workspaceId },
          data: {
            taskAssignee: assignment.name,
            taskAssigneeEmail: assignment.email,
            // Assign now, due when the obligation is due unless a task date exists.
            taskDueDate: finding?.dueDate ?? null,
            // Materialise a title so the finding detail and email never show a
            // bare obligation when the pipeline left taskTitle empty.
            ...(finding && !finding.taskTitle ? { taskTitle: taskTitleFor(finding) } : {}),
          },
        });
      }
    },
    { maxWait: 30_000, timeout: 120_000 },
  );

  const groups = new Map<string, AllocateTaskGroup>();
  for (const assignment of assignments) {
    const group = groups.get(assignment.userId) ?? {
      userId: assignment.userId,
      name: assignment.name,
      email: assignment.email,
      count: 0,
    };
    group.count += 1;
    groups.set(assignment.userId, group);
  }

  const byAssignee = [...groups.values()].sort(
    (left, right) => right.count - left.count || (left.userId < right.userId ? -1 : 1),
  );

  // One audit row per batch instead of per finding keeps the trail readable.
  await recordAudit({
    workspaceId: actor.workspaceId,
    actorId: actor.userId,
    action: "finding.tasks_allocated",
    entity: "Finding",
    metadata: {
      mode: input.mode,
      reassign: input.reassign,
      allocated: assignments.length,
      skipped,
      assignees: byAssignee.map((group) => ({ userId: group.userId, count: group.count })),
    },
  });

  await Promise.all(
    byAssignee.map((group) =>
      createNotification({
        workspaceId: actor.workspaceId,
        userId: group.userId,
        type: "ASSIGNMENT",
        title:
          group.count === 1
            ? "A remediation task was assigned to you"
            : `${group.count} remediation tasks were assigned to you`,
        body: `${actor.name} allocated ${
          group.count === 1 ? "a remediation task" : `${group.count} remediation tasks`
        } to you. Open Findings to review citations and deadlines.`,
        href: "/app/findings",
      }).catch(() => null),
    ),
  );

  // One summary email per assignee, keyed by the exact set of findings so a
  // retried request cannot mail the same person twice for the same work.
  for (const group of byAssignee) {
    const own = assignments.filter((assignment) => assignment.userId === group.userId);
    const first = own[0] ? byFindingId.get(own[0].findingId) : undefined;
    if (!first) {
      continue;
    }

    const dueDate = own.reduce<Date>((earliest, assignment) => {
      const finding = byFindingId.get(assignment.findingId);
      return finding && finding.dueDate < earliest ? finding.dueDate : earliest;
    }, first.dueDate);

    const setId = createHash("sha256")
      .update(
        own
          .map((assignment) => assignment.findingId)
          .sort()
          .join(","),
      )
      .digest("hex")
      .slice(0, 32);

    try {
      await enqueueEmail({
        event: "finding.remediation_task",
        to: group.email,
        userId: group.userId,
        workspaceId: actor.workspaceId,
        idempotencyKey: `allocation:${actor.workspaceId}:${group.userId}:${setId}`,
        payload: {
          assigneeName: group.name,
          workspaceName: actor.workspaceName,
          taskTitle: taskTitleFor(first),
          findingReference: `${first.obligation.reference}${
            group.count > 1 ? ` (+${group.count - 1} more)` : ""
          }`,
          dueDate: formatDueDate(dueDate),
          reviewerName: actor.name,
          workspaceUrl: `${env.APP_URL}/app/findings`,
          reviewApproved: false,
        },
      });
    } catch (error) {
      logger.warn(
        {
          userId: group.userId,
          errorName: error instanceof Error ? error.name : "UnknownError",
        },
        "allocation email enqueue failed",
      );
    }
  }

  return { mode: input.mode, allocated: assignments.length, skipped, byAssignee };
}
