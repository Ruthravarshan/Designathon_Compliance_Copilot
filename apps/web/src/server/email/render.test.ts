import { describe, expect, it } from "vitest";
import { renderEmail } from "./render";

const appUrl = "http://localhost:3000";

describe("email templates", () => {
  it("renders the welcome email with a safe CTA", () => {
    const rendered = renderEmail("welcome", { name: "Ada", loginUrl: appUrl });

    expect(rendered.subject).toBe("Welcome to PolicyPulse");
    expect(rendered.html).toContain("Welcome, Ada");
    expect(rendered.html).toContain(`href="${appUrl}"`);
    expect(rendered.text).toContain(appUrl);
  });

  it("brands the shell with the PolicyPulse lockup, preferences, and no external images", () => {
    const rendered = renderEmail("finding.remediation_task", {
      assigneeName: "Ruthravarshan",
      workspaceName: "Hexa Demo",
      taskTitle: "Cut incident reporting to 6 hours",
      findingReference: "OBL-IRDAI-irdai-cyber-2023-01-01",
      dueDate: "17 Nov 2026",
      reviewerName: "Rajeshwari",
      workspaceUrl: `${appUrl}/app/findings/f_1`,
      reviewApproved: true,
    });

    expect(rendered.html).toContain("PolicyPulse");
    expect(rendered.html).toContain("by Hexaware");
    expect(rendered.html).toContain(`${appUrl}/app/settings/email`);
    expect(rendered.html).toContain("never ask for your password");
    expect(rendered.html).toContain(`© ${new Date().getFullYear()}`);
    expect(rendered.html).not.toContain("<img");
  });

  it("always ships a readable plain-text alternative", () => {
    const rendered = renderEmail("workspace.invitation", {
      workspaceName: "Hexa Demo",
      inviterName: "Grace",
      acceptUrl: `${appUrl}/invite/abc`,
      expiresInHours: 48,
    });

    expect(rendered.text).toContain("WORKSPACE INVITATION");
    expect(rendered.text).toContain("Join Hexa Demo");
    expect(rendered.text).toContain(`Accept invitation: ${appUrl}/invite/abc`);
    expect(rendered.text).toContain("Security: PolicyPulse will never ask for your password");
  });

  it("renders the invitation email", () => {
    const rendered = renderEmail("workspace.invitation", {
      workspaceName: "Hexa Demo",
      inviterName: "Grace",
      acceptUrl: `${appUrl}/invite/abc`,
      expiresInHours: 48,
    });

    expect(rendered.subject).toBe("You're invited to Hexa Demo");
    expect(rendered.html).toContain("Grace invited you to Hexa Demo");
    expect(rendered.html).toContain("expires in 48 hours");
  });

  it("renders the role change email", () => {
    const rendered = renderEmail("member.role_changed", {
      workspaceName: "Hexa Demo",
      role: "ADMIN",
      changedByName: "Grace",
      workspaceUrl: `${appUrl}/w/hexa-demo`,
    });

    expect(rendered.subject).toContain("Hexa Demo");
    expect(rendered.html).toContain("changed your role to ADMIN");
  });

  it("renders the member removal email without a CTA", () => {
    const rendered = renderEmail("member.removed", {
      workspaceName: "Hexa Demo",
      removedByName: "Grace",
    });

    expect(rendered.subject).toBe("You were removed from Hexa Demo");
    expect(rendered.html).not.toContain("Open workspace");
  });

  it("renders the password reset email", () => {
    const rendered = renderEmail("password.reset", {
      name: "Ada",
      resetUrl: `${appUrl}/reset?token=secret`,
      expiresInMinutes: 30,
    });

    expect(rendered.subject).toBe("Reset your PolicyPulse password");
    expect(rendered.html).toContain("expires in 30 minutes");
    expect(rendered.text).toContain("/reset?token=secret");
  });

  it("renders the activity digest with a preferences link", () => {
    const rendered = renderEmail("notification.digest", {
      name: "Ada",
      workspaceName: "Hexa Demo",
      summary: "3 tasks moved\n1 member joined",
      workspaceUrl: `${appUrl}/w/hexa-demo`,
      preferencesUrl: `${appUrl}/settings/email`,
    });

    expect(rendered.html).toContain("3 tasks moved<br>1 member joined");
    expect(rendered.html).toContain(`${appUrl}/settings/email`);
  });

  it("renders an approved remediation task with a due date and no publish claim", () => {
    const rendered = renderEmail("finding.remediation_task", {
      assigneeName: "Ruthravarshan",
      workspaceName: "Hexa Demo",
      taskTitle: "Cut incident reporting to 6 hours",
      findingReference: "OBL-IRDAI-irdai-cyber-2023-01-01",
      dueDate: "17 Nov 2026",
      reviewerName: "Rajeshwari",
      workspaceUrl: `${appUrl}/app/findings/f_1`,
      reviewApproved: true,
    });

    expect(rendered.subject).toBe("Remediation task: Cut incident reporting to 6 hours");
    expect(rendered.html).toContain("Hi Ruthravarshan,");
    expect(rendered.html).toContain("Rajeshwari approved a policy redline");
    expect(rendered.html).toContain("Target date: 17 Nov 2026");
    expect(rendered.html).toContain("does not publish a policy");
    expect(rendered.text).toContain("Ruthravarshan");
  });

  it("addresses the assignee without claiming approval on a bulk allocation email", () => {
    const rendered = renderEmail("finding.remediation_task", {
      assigneeName: "Sana Iqbal",
      workspaceName: "Hexa Demo",
      taskTitle: "Move regulated keys to BYOK",
      findingReference: "OBL-IRDAI-irdai-cyber-2023-268-01",
      dueDate: "24 Nov 2026",
      reviewerName: "Rajeshwari",
      workspaceUrl: `${appUrl}/app/findings`,
      reviewApproved: false,
    });

    expect(rendered.html).toContain("Hi Sana Iqbal,");
    expect(rendered.html).toContain("Rajeshwari assigned you a remediation task in Hexa Demo");
    expect(rendered.html).not.toContain("approved a policy redline");
  });

  it("escapes user-controlled content", () => {
    const rendered = renderEmail("welcome", {
      name: "<script>alert(1)</script>",
      loginUrl: appUrl,
    });

    expect(rendered.html).not.toContain("<script>");
    expect(rendered.html).toContain("&lt;script&gt;");
  });

  it("strips CRLF from subject headers", () => {
    const rendered = renderEmail("workspace.invitation", {
      workspaceName: "Acme\r\nBcc: attacker@example.com",
      inviterName: "Grace",
      acceptUrl: `${appUrl}/invite/abc`,
      expiresInHours: 48,
    });

    expect(rendered.subject).not.toMatch(/[\r\n]/);
  });

  it("blocks non-http call-to-action URLs", () => {
    const rendered = renderEmail("welcome", {
      name: "Ada",
      loginUrl: "javascript:alert(1)",
    });

    expect(rendered.html).not.toContain("javascript:");
    expect(rendered.html).toContain('href="#"');
  });
});
