import { describe, expect, it } from "vitest";
import { notificationTypeLabel, notificationTypeTone, relativeTime } from "./format";

const NOW = new Date("2026-03-10T12:00:00.000Z");

describe("relativeTime", () => {
  it("returns a dash for missing or invalid values", () => {
    expect(relativeTime(null, NOW)).toBe("—");
    expect(relativeTime(undefined, NOW)).toBe("—");
    expect(relativeTime("not-a-date", NOW)).toBe("—");
    expect(relativeTime(NOW, Number.NaN)).toBe("—");
  });

  it("treats sub-minute and future stamps as just now", () => {
    expect(relativeTime("2026-03-10T11:59:01.000Z", NOW)).toBe("just now");
    expect(relativeTime("2026-03-10T12:05:00.000Z", NOW)).toBe("just now");
  });

  it("formats minutes, hours and days", () => {
    expect(relativeTime("2026-03-10T11:55:00.000Z", NOW)).toBe("5m ago");
    expect(relativeTime("2026-03-10T09:00:00.000Z", NOW)).toBe("3h ago");
    expect(relativeTime("2026-03-07T12:00:00.000Z", NOW)).toBe("3d ago");
  });

  it("falls back to an absolute date after a week", () => {
    expect(relativeTime("2026-02-20T12:00:00.000Z", NOW)).toBe("20 Feb 2026");
  });

  it("accepts Date instances and numeric references", () => {
    expect(relativeTime(new Date("2026-03-10T11:00:00.000Z"), NOW.getTime())).toBe("1h ago");
  });
});

describe("notificationTypeLabel", () => {
  it("maps known types and humanizes unknown ones", () => {
    expect(notificationTypeLabel("POLICY_CHECK")).toBe("Policy check");
    expect(notificationTypeLabel("WATCH")).toBe("Watch");
    expect(notificationTypeLabel("CUSTOM_ALERT")).toBe("Custom alert");
  });
});

describe("notificationTypeTone", () => {
  it("maps known types and defaults unknown ones to neutral", () => {
    expect(notificationTypeTone("ASSIGNMENT")).toBe("brand");
    expect(notificationTypeTone("INGESTION")).toBe("accent");
    expect(notificationTypeTone("SYSTEM")).toBe("outline");
    expect(notificationTypeTone("CUSTOM_ALERT")).toBe("neutral");
  });
});
