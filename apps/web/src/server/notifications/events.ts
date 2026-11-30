import "server-only";
import { logger } from "@/lib/logger";
import { notifyUsers, resolveWorkspaceRecipients } from "./service";

const ADMIN_ROLES = ["OWNER", "ADMIN"] as const;

function errorName(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError";
}

async function recipientsExcept(workspaceId: string, actorUserId?: string): Promise<string[]> {
  const recipients = await resolveWorkspaceRecipients(workspaceId, ADMIN_ROLES);
  return actorUserId ? recipients.filter((userId) => userId !== actorUserId) : recipients;
}

/** Fan-out is best-effort: a notification failure must never fail the write. */
async function safeNotify(
  label: string,
  workspaceId: string,
  run: () => Promise<unknown>,
): Promise<void> {
  try {
    await run();
  } catch (error) {
    logger.warn({ label, workspaceId, errorName: errorName(error) }, "in-app notification failed");
  }
}

export async function notifyDocumentIngested(input: {
  workspaceId: string;
  actorUserId: string;
  documentId: string;
  reference: string;
  title: string;
  findings: number;
}): Promise<void> {
  await safeNotify("ingestion", input.workspaceId, async () => {
    const recipients = await recipientsExcept(input.workspaceId, input.actorUserId);
    await notifyUsers(recipients, {
      workspaceId: input.workspaceId,
      type: "INGESTION",
      title: `New circular: ${input.reference}`,
      body: `${input.title} was ingested with ${input.findings} finding${
        input.findings === 1 ? "" : "s"
      } ready for review.`,
      href: `/app/circulars/${input.documentId}`,
      dedupeKey: `ingest:${input.documentId}`,
    });
  });
}

export async function notifyWatchRun(input: {
  workspaceId: string;
  runId: string;
  status: string;
  ingested: number;
  revisions: number;
  newFindings: number;
  actorUserId?: string;
}): Promise<void> {
  const interesting =
    input.ingested + input.revisions + input.newFindings > 0 ||
    input.status === "FAILED" ||
    input.status === "PARTIAL";
  if (!interesting) {
    return;
  }

  await safeNotify("watch", input.workspaceId, async () => {
    const recipients = await recipientsExcept(input.workspaceId, input.actorUserId);
    await notifyUsers(recipients, {
      workspaceId: input.workspaceId,
      type: "WATCH",
      title:
        input.status === "FAILED"
          ? "Regulatory watch run failed"
          : input.status === "PARTIAL"
            ? "Regulatory watch finished with errors"
            : "Regulatory watch found changes",
      body: `${input.ingested} new circular(s), ${input.revisions} revision(s), ${input.newFindings} new finding(s).`,
      href: "/app/watch",
      dedupeKey: `watch-run:${input.runId}`,
    });
  });
}

export async function notifyPolicyCheckInApp(input: {
  workspaceId: string;
  actorUserId: string;
  checkId: string;
  policyId: string;
  policyCode: string;
  result: string;
  summary: string;
}): Promise<void> {
  await safeNotify("policy-check", input.workspaceId, async () => {
    const recipients = await recipientsExcept(input.workspaceId, input.actorUserId);
    await notifyUsers(recipients, {
      workspaceId: input.workspaceId,
      type: "POLICY_CHECK",
      title: `${input.policyCode} check: ${input.result.replace(/_/g, " ").toLowerCase()}`,
      body: input.summary,
      href: `/app/policies/${input.policyId}`,
      dedupeKey: `policy-check:${input.checkId}`,
    });
  });
}

export async function notifyReviewDecision(input: {
  workspaceId: string;
  actorUserId: string;
  findingId: string;
  action: "APPROVED" | "APPROVED_WITH_EDITS" | "REJECTED";
  reference: string;
  title: string;
}): Promise<void> {
  await safeNotify("review", input.workspaceId, async () => {
    const recipients = await recipientsExcept(input.workspaceId, input.actorUserId);
    await notifyUsers(recipients, {
      workspaceId: input.workspaceId,
      type: "REVIEW",
      title: `Finding ${input.reference} ${input.action.replace(/_/g, " ").toLowerCase()}`,
      body: input.title,
      href: `/app/findings/${input.findingId}`,
      dedupeKey: `review:${input.findingId}:${input.action}`,
    });
  });
}
