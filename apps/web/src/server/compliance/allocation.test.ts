import { describe, expect, it } from "vitest";
import { allocateFindings, type AllocationFinding, type AllocationMember } from "./allocation";

function member(userId: string, openTasks = 0, name = userId.toUpperCase()): AllocationMember {
  return { userId, name, email: `${userId}@hexa.example`, role: "MEMBER", openTasks };
}

function finding(
  id: string,
  severity: AllocationFinding["severity"] = "MEDIUM",
  dueDate: Date | null = null,
): AllocationFinding {
  return { id, title: `Task ${id}`, severity, dueDate };
}

function counts(assignments: ReturnType<typeof allocateFindings>): Map<string, number> {
  const result = new Map<string, number>();
  for (const assignment of assignments) {
    result.set(assignment.userId, (result.get(assignment.userId) ?? 0) + 1);
  }
  return result;
}

describe("allocateFindings", () => {
  it("returns nothing when there are no members or no findings", () => {
    expect(
      allocateFindings({ members: [], findings: [finding("f1")], mode: "least_loaded" }),
    ).toEqual([]);
    expect(
      allocateFindings({ members: [member("member-a")], findings: [], mode: "round_robin" }),
    ).toEqual([]);
  });

  it("orders findings by severity, then deadline, then id", () => {
    const due = new Date("2026-04-01T00:00:00.000Z");
    const later = new Date("2026-06-01T00:00:00.000Z");

    const assignments = allocateFindings({
      members: [member("member-a")],
      findings: [
        finding("f-low", "LOW", due),
        finding("f-null-due", "HIGH", null),
        finding("f-medium-late", "MEDIUM", later),
        finding("f-medium-early-b", "MEDIUM", due),
        finding("f-medium-early-a", "MEDIUM", due),
        finding("f-critical", "CRITICAL", later),
      ],
      mode: "round_robin",
    });

    expect(assignments.map((assignment) => assignment.findingId)).toEqual([
      "f-critical",
      "f-null-due",
      "f-medium-early-a",
      "f-medium-early-b",
      "f-medium-late",
      "f-low",
    ]);
  });

  it("deals round-robin so equal members differ by at most one task", () => {
    const assignments = allocateFindings({
      members: [member("member-a"), member("member-b"), member("member-c")],
      findings: [
        finding("f1", "CRITICAL"),
        finding("f2", "HIGH"),
        finding("f3"),
        finding("f4"),
        finding("f5"),
        finding("f6"),
        finding("f7"),
        finding("f8"),
      ],
      mode: "round_robin",
    });

    expect(assignments).toHaveLength(8);
    const load = counts(assignments);
    expect([...load.values()].sort()).toEqual([2, 3, 3]);
  });

  it("starts round-robin with the least loaded member", () => {
    const assignments = allocateFindings({
      members: [member("member-a", 4), member("member-b", 0)],
      findings: [finding("f1", "CRITICAL"), finding("f2", "HIGH")],
      mode: "round_robin",
    });

    expect(assignments[0]?.userId).toBe("member-b");
    expect(assignments[1]?.userId).toBe("member-a");
  });

  it("balances existing load before adding new work in least_loaded mode", () => {
    const assignments = allocateFindings({
      members: [member("member-a", 5), member("member-b", 0)],
      findings: [finding("f1", "CRITICAL"), finding("f2", "HIGH"), finding("f3")],
      mode: "least_loaded",
    });

    // member-b absorbs the batch until its running load reaches member-a's.
    expect(counts(assignments)).toEqual(new Map([["member-b", 3]]));
  });

  it("keeps a single member's queue in priority order", () => {
    const assignments = allocateFindings({
      members: [member("member-a", 2)],
      findings: [finding("f-low", "LOW"), finding("f-critical", "CRITICAL")],
      mode: "least_loaded",
    });

    expect(assignments.map((assignment) => assignment.findingId)).toEqual(["f-critical", "f-low"]);
    expect(assignments.every((assignment) => assignment.userId === "member-a")).toBe(true);
  });

  it("breaks equal-load ties by member id so the result is deterministic", () => {
    const assignments = allocateFindings({
      members: [member("member-b"), member("member-a")],
      findings: [finding("f1"), finding("f2")],
      mode: "least_loaded",
    });

    expect(assignments.map((assignment) => assignment.userId)).toEqual(["member-a", "member-b"]);
  });

  it("is deterministic under shuffled input and repeated member ids", () => {
    const members = [member("member-c", 1), member("member-a", 1), member("member-b", 1)];
    const findings = [
      finding("f4", "MEDIUM", new Date("2026-05-02T00:00:00.000Z")),
      finding("f1", "CRITICAL", new Date("2026-05-09T00:00:00.000Z")),
      finding("f3", "HIGH", null),
      finding("f2", "HIGH", new Date("2026-05-01T00:00:00.000Z")),
    ];

    const first = allocateFindings({ members, findings, mode: "round_robin" });
    const shuffled = allocateFindings({
      members: [members[2], members[0], members[1], members[0]].filter(
        (entry): entry is AllocationMember => entry !== undefined,
      ),
      findings: [findings[2], findings[0], findings[3], findings[1]].filter(
        (entry): entry is AllocationFinding => entry !== undefined,
      ),
      mode: "round_robin",
    });

    expect(shuffled).toEqual(first);
  });

  it("never assigns work to a member twice in a row when loads are equal", () => {
    const assignments = allocateFindings({
      members: [member("member-a"), member("member-b")],
      findings: [finding("f1"), finding("f2"), finding("f3"), finding("f4")],
      mode: "round_robin",
    });

    const owners = assignments.map((assignment) => assignment.userId);
    for (let index = 1; index < owners.length; index += 1) {
      expect(owners[index]).not.toBe(owners[index - 1]);
    }
  });
});
