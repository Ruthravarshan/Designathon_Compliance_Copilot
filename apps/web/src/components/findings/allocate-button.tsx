"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { UsersThree, WarningCircle } from "@phosphor-icons/react";
import { parseApiResponse } from "@/components/ui/api-helpers";
import { Button } from "@/components/ui/button";
import { Checkbox, Select } from "@/components/ui/field";

type AllocateMode = "least_loaded" | "round_robin";

interface AllocateResult {
  mode: AllocateMode;
  allocated: number;
  skipped: number;
  byAssignee: Array<{ userId: string; name: string; email: string; count: number }>;
}

interface FeedbackError {
  message: string;
  requestId: string | null;
}

const MODE_LABELS: Record<AllocateMode, string> = {
  least_loaded: "Least loaded",
  round_robin: "Round robin",
};

export function AllocateButton() {
  const router = useRouter();
  const [mode, setMode] = useState<AllocateMode>("least_loaded");
  const [reassign, setReassign] = useState(false);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [assignees, setAssignees] = useState<AllocateResult["byAssignee"]>([]);
  const [error, setError] = useState<FeedbackError | null>(null);

  async function allocate(): Promise<void> {
    setPending(true);
    setNotice(null);
    setAssignees([]);
    setError(null);

    try {
      const response = await fetch("/api/findings/allocate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode, reassign }),
      });
      const parsed = await parseApiResponse<AllocateResult>(response);

      if (!parsed.ok) {
        setError({
          message: parsed.error.message,
          requestId: parsed.error.requestId ?? null,
        });
        return;
      }

      const { allocated, skipped, byAssignee } = parsed.data;
      if (allocated === 0) {
        setNotice(
          skipped > 0
            ? `No unassigned tasks needed allocation. ${skipped} finding${
                skipped === 1 ? "" : "s"
              } skipped.`
            : "No eligible findings to allocate yet.",
        );
      } else {
        setAssignees(byAssignee);
        setNotice(
          `Allocated ${allocated} task${allocated === 1 ? "" : "s"} across ${
            byAssignee.length
          } member${byAssignee.length === 1 ? "" : "s"}${
            skipped > 0 ? ` · ${skipped} skipped` : ""
          }. A remediation email was sent to each assignee.`,
        );
      }
      router.refresh();
    } catch {
      setError({
        message:
          "The allocation request did not reach the server. Check your connection and retry.",
        requestId: null,
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col items-stretch gap-2 sm:items-end">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="Allocation mode"
          value={mode}
          disabled={pending}
          onChange={(event) =>
            setMode(event.target.value === "round_robin" ? "round_robin" : "least_loaded")
          }
          className="h-10 min-h-9 w-auto min-w-[9.5rem] py-1 text-xs"
        >
          {(Object.keys(MODE_LABELS) as AllocateMode[]).map((key) => (
            <option key={key} value={key}>
              {MODE_LABELS[key]}
            </option>
          ))}
        </Select>
        <Checkbox
          id="allocate-reassign"
          label="Reassign"
          description="Include findings that already have an owner."
          checked={reassign}
          disabled={pending}
          onChange={setReassign}
          className="min-h-9 py-0"
        />
        <Button
          size="sm"
          pending={pending}
          pendingLabel="Allocating…"
          onClick={() => void allocate()}
        >
          <UsersThree size={14} weight="bold" aria-hidden="true" />
          Allocate tasks
        </Button>
      </div>

      <div aria-live="polite" className="w-full max-w-[46ch] text-right">
        {notice ? (
          <p role="status" className="text-xs leading-relaxed text-muted">
            {notice}
          </p>
        ) : null}
        {assignees.length > 0 ? (
          <ul className="mt-1.5 space-y-0.5">
            {assignees.map((group) => (
              <li key={group.userId} className="truncate text-[11px] leading-relaxed text-muted">
                {group.name} · <span className="font-mono text-[10px]">{group.email}</span> ·{" "}
                {group.count} task{group.count === 1 ? "" : "s"}
              </li>
            ))}
          </ul>
        ) : null}
        {error ? (
          <p role="alert" className="flex items-start justify-end gap-1.5 text-xs text-fg">
            <WarningCircle
              size={14}
              weight="fill"
              aria-hidden="true"
              className="mt-0.5 shrink-0 text-danger"
            />
            <span>
              <span className="font-semibold">Error:</span> {error.message}
              {error.requestId ? (
                <span className="ml-1 font-mono text-[10px] text-muted">({error.requestId})</span>
              ) : null}
            </span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
