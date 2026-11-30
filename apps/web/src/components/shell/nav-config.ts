export interface NavLinkSpec {
  id: string;
  href: string;
  label: string;
  exact?: boolean;
}

export interface NavGroupSpec {
  id: string;
  label: string;
  items: readonly NavLinkSpec[];
}

/**
 * Derive sidebar and mobile drawer groups strictly from resolved RBAC capabilities.
 * Never inspect role strings here; keep every href pointing at a route that exists.
 */
export function buildNavGroups(permissions: ReadonlySet<string>): NavGroupSpec[] {
  const groups: NavGroupSpec[] = [
    {
      id: "overview",
      label: "Overview",
      items: [{ id: "overview", href: "/app", label: "Overview", exact: true }],
    },
  ];

  const workbench: NavLinkSpec[] = [];
  if (permissions.has("document:read")) {
    workbench.push({ id: "circulars", href: "/app/circulars", label: "Circulars" });
  }
  if (permissions.has("watch:read")) {
    workbench.push({ id: "watch", href: "/app/watch", label: "Regulatory watch" });
  }
  if (permissions.has("finding:read")) {
    workbench.push({ id: "findings", href: "/app/findings", label: "Findings" });
  }
  if (permissions.has("policy:read")) {
    workbench.push({ id: "policies", href: "/app/policies", label: "Policies" });
  }
  if (permissions.has("assistant:ask")) {
    workbench.push({ id: "assistant", href: "/app/assistant", label: "Policy Q&A" });
  }
  if (permissions.has("document:read")) {
    workbench.push({ id: "data", href: "/app/data", label: "Data discovery" });
  }
  if (workbench.length > 0) {
    groups.push({ id: "workbench", label: "Workbench", items: workbench });
  }

  const governance: NavLinkSpec[] = [];
  if (permissions.has("audit:read")) {
    governance.push({ id: "audit", href: "/app/audit", label: "Audit trail" });
  }
  if (permissions.has("email:send")) {
    governance.push({ id: "email", href: "/app/settings/email", label: "Email settings" });
  }
  if (governance.length > 0) {
    groups.push({ id: "governance", label: "Governance", items: governance });
  }

  return groups;
}
