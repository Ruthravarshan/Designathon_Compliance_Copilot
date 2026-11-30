import { formatDate, humanize } from "@/lib/format";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;

export type NotificationTone = "brand" | "accent" | "outline" | "neutral";

const TYPE_TONES: Record<string, NotificationTone> = {
  INGESTION: "accent",
  ASSIGNMENT: "brand",
  REVIEW: "brand",
  POLICY_CHECK: "accent",
  WATCH: "outline",
  MEMBER: "neutral",
  SYSTEM: "outline",
};

const TYPE_LABELS: Record<string, string> = {
  INGESTION: "Ingestion",
  ASSIGNMENT: "Assignment",
  REVIEW: "Review",
  POLICY_CHECK: "Policy check",
  WATCH: "Watch",
  MEMBER: "Member",
  SYSTEM: "System",
};

/**
 * Compact relative stamp for notification rows ("just now", "3m ago").
 * Anything older than a week falls back to the absolute date helper so the
 * list never shows a vague "23d ago".
 */
export function relativeTime(
  value: Date | string | null | undefined,
  now: Date | number = Date.now(),
): string {
  if (!value) {
    return "—";
  }

  const date = value instanceof Date ? value : new Date(value);
  const reference = now instanceof Date ? now.getTime() : now;
  if (Number.isNaN(date.getTime()) || Number.isNaN(reference)) {
    return "—";
  }

  const elapsed = reference - date.getTime();
  if (elapsed < MINUTE) {
    return "just now";
  }
  if (elapsed < HOUR) {
    return `${Math.floor(elapsed / MINUTE)}m ago`;
  }
  if (elapsed < DAY) {
    return `${Math.floor(elapsed / HOUR)}h ago`;
  }
  if (elapsed < WEEK) {
    return `${Math.floor(elapsed / DAY)}d ago`;
  }
  return formatDate(date);
}

export function notificationTypeLabel(type: string): string {
  return TYPE_LABELS[type] ?? humanize(type);
}

export function notificationTypeTone(type: string): NotificationTone {
  return TYPE_TONES[type] ?? "neutral";
}
