import type { Severity } from "@/lib/compliance/types";

/**
 * Pure remediation-task allocation. No database, no clock, no randomness:
 * the same inputs always produce the same assignments so a retried request
 * cannot silently reshuffle work across the team.
 */

export const ALLOCATION_MODES = ["round_robin", "least_loaded"] as const;
export type AllocationMode = (typeof ALLOCATION_MODES)[number];

const SEVERITY_RANK: Record<Severity, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
};

export interface AllocationMember {
  userId: string;
  name: string;
  email: string;
  role: string;
  /** Findings this member already owns, used to even out the next batch. */
  openTasks: number;
}

export interface AllocationFinding {
  id: string;
  title: string;
  severity: Severity;
  dueDate: Date | null;
}

export interface AllocationAssignment {
  findingId: string;
  userId: string;
  name: string;
  email: string;
}

export interface AllocateInput {
  members: readonly AllocationMember[];
  findings: readonly AllocationFinding[];
  mode: AllocationMode;
}

function compareText(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

function normalizeLoad(openTasks: number): number {
  if (!Number.isFinite(openTasks)) {
    return 0;
  }
  return Math.max(0, Math.trunc(openTasks));
}

/** Critical first, then the nearest deadline, then id for a stable tie-break. */
function orderFindings(findings: readonly AllocationFinding[]): readonly AllocationFinding[] {
  return [...findings].sort((left, right) => {
    const severity = SEVERITY_RANK[left.severity] - SEVERITY_RANK[right.severity];
    if (severity !== 0) {
      return severity;
    }

    const leftDue = left.dueDate ? left.dueDate.getTime() : Number.POSITIVE_INFINITY;
    const rightDue = right.dueDate ? right.dueDate.getTime() : Number.POSITIVE_INFINITY;
    if (leftDue !== rightDue) {
      return leftDue < rightDue ? -1 : 1;
    }

    return compareText(left.id, right.id);
  });
}

/** Lightest first so a round-robin queue starts with the least loaded member. */
function orderMembers(members: readonly AllocationMember[]): AllocationMember[] {
  const unique = new Map<string, AllocationMember>();
  for (const member of members) {
    unique.set(member.userId, member);
  }

  return [...unique.values()].sort((left, right) => {
    const load = normalizeLoad(left.openTasks) - normalizeLoad(right.openTasks);
    return load !== 0 ? load : compareText(left.userId, right.userId);
  });
}

function leastLoadedIndex(loads: readonly number[]): number {
  let winner = 0;
  for (let index = 1; index < loads.length; index += 1) {
    const current = loads[index];
    const best = loads[winner];
    if (current !== undefined && best !== undefined && current < best) {
      winner = index;
    }
  }
  return winner;
}

/**
 * - `least_loaded` gives every finding to the member with the smallest running
 *   load, starting from their existing open task count, so new work closes the
 *   gap rather than widening it.
 * - `round_robin` walks the members in load order and deals one finding each
 *   before wrapping; existing load decides who starts, then the deal rotates.
 *
 * Assignments are returned in finding priority order (critical and overdue
 * first) so callers can log or notify in the same order they render.
 */
export function allocateFindings(input: AllocateInput): AllocationAssignment[] {
  const orderedFindings = orderFindings(input.findings);
  const members = orderMembers(input.members);

  if (orderedFindings.length === 0 || members.length === 0) {
    return [];
  }

  const loads = members.map((member) => normalizeLoad(member.openTasks));
  const assignments: AllocationAssignment[] = [];

  if (input.mode === "least_loaded") {
    for (const finding of orderedFindings) {
      const index = leastLoadedIndex(loads);
      const member = members[index];
      if (!member) {
        continue;
      }
      assignments.push(assignmentFor(finding, member));
      loads[index] = (loads[index] ?? 0) + 1;
    }
    return assignments;
  }

  let cursor = 0;
  for (const finding of orderedFindings) {
    const index = cursor % members.length;
    const member = members[index];
    if (!member) {
      continue;
    }
    assignments.push(assignmentFor(finding, member));
    loads[index] = (loads[index] ?? 0) + 1;
    cursor += 1;
  }

  return assignments;
}

function assignmentFor(finding: AllocationFinding, member: AllocationMember): AllocationAssignment {
  return {
    findingId: finding.id,
    userId: member.userId,
    name: member.name,
    email: member.email,
  };
}
