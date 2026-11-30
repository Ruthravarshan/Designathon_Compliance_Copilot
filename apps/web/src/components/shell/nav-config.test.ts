import { describe, expect, it } from "vitest";
import { buildNavGroups } from "./nav-config";

const REAL_ROUTES = new Set([
  "/app",
  "/app/circulars",
  "/app/watch",
  "/app/findings",
  "/app/policies",
  "/app/assistant",
  "/app/data",
  "/app/audit",
  "/app/settings/email",
]);

function flattenIds(permissions: readonly string[]): string[] {
  return buildNavGroups(new Set(permissions)).flatMap((group) =>
    group.items.map((item) => item.id),
  );
}

describe("buildNavGroups", () => {
  it("shows only overview when no extra permissions are granted", () => {
    expect(flattenIds([])).toEqual(["overview"]);
  });

  it("shows the full workbench for a reader", () => {
    const ids = flattenIds([
      "document:read",
      "watch:read",
      "finding:read",
      "policy:read",
      "assistant:ask",
    ]);
    expect(ids).toEqual([
      "overview",
      "circulars",
      "watch",
      "findings",
      "policies",
      "assistant",
      "data",
    ]);
  });

  it("adds governance links only when the actor can use them", () => {
    expect(flattenIds(["document:read"])).not.toContain("audit");
    expect(flattenIds(["document:read", "audit:read", "email:send"])).toEqual([
      "overview",
      "circulars",
      "data",
      "audit",
      "email",
    ]);
  });

  it("only links to routes that exist", () => {
    const perms = [
      "document:read",
      "watch:read",
      "finding:read",
      "policy:read",
      "assistant:ask",
      "audit:read",
      "email:send",
    ];
    const hrefs = buildNavGroups(new Set(perms)).flatMap((group) =>
      group.items.map((item) => item.href),
    );
    for (const href of hrefs) {
      expect(REAL_ROUTES.has(href)).toBe(true);
    }
  });
});
