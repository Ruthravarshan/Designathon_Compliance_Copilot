import type { EmailEvent, EmailPayloads } from "./events";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

// Official Hexaware palette tokens only (docs/BRAND.md). Email cannot load web
// fonts, so the brand typeface is mapped to the system sans stack.
const BRAND = {
  canvas: "#F8F8F9",
  surface: "#FFFFFF",
  surface2: "#EEEFF2",
  line: "#CBD0E5",
  fg: "#040D43",
  muted: "#535983",
  brand: "#3C2CDA",
  brandInk: "#FFFFFF",
  dark: "#040D43",
  darkSurface: "#07125E",
  darkInk: "#EEEFF2",
  darkMuted: "#8088A7",
  darkLine: "#535983",
  support: "#1D86FF",
};

const FONT = "Arial,Helvetica,sans-serif";
const YEAR = new Date().getFullYear();
const PRODUCT_NAME = "PolicyPulse";
const COMPANY_NAME = "Hexaware";
const SECURITY_LINE =
  "Security: PolicyPulse will never ask for your password, payment details, or sign-in codes by email.";

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHeader(value: string): string {
  return value
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, 200);
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

function safeHref(value: string): string {
  return isHttpUrl(value) ? escapeHtml(value.trim()) : "#";
}

/** Derives the email-preferences page from a trusted app URL. */
function preferencesFor(appUrl: string): string | undefined {
  if (!isHttpUrl(appUrl)) {
    return undefined;
  }
  try {
    return `${new URL(appUrl.trim()).origin}/app/settings/email`;
  } catch {
    return undefined;
  }
}

interface Copy {
  html: string;
  text: string;
}

interface DetailRow {
  label: string;
  value: string;
}

interface EmailLayout {
  preview: string;
  chip: string;
  eyebrow: string;
  heading: string;
  body: Copy[];
  rows?: DetailRow[];
  cta?: { label: string; url: string };
  note?: { title: string; text: string };
  reason: string;
  preferencesUrl?: string;
  workspaceName?: string;
}

function paragraph(text: string): Copy {
  return {
    html: `<p style="margin:0 0 14px;font:400 15px/1.65 ${FONT};color:${BRAND.muted};">${escapeHtml(text)}</p>`,
    text,
  };
}

function summaryPanel(summary: string): Copy {
  const htmlLines = escapeHtml(summary).replace(/\n/g, "<br>");
  return {
    html: `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:2px 0 20px;">
<tr><td style="padding:16px 18px;background-color:${BRAND.canvas};border:1px solid ${BRAND.line};border-left:3px solid ${BRAND.brand};border-radius:8px;font:400 14px/1.7 ${FONT};color:${BRAND.fg};">${htmlLines}</td></tr>
</table>`,
    text: summary,
  };
}

function detailsCard(rows: DetailRow[]): string {
  const body = rows
    .map((row, index) => {
      const border = index === rows.length - 1 ? "" : `border-bottom:1px solid ${BRAND.line};`;
      return `<tr><td style="padding:11px 18px;${border}">
<div style="font:600 10px/1.4 ${FONT};letter-spacing:0.14em;text-transform:uppercase;color:${BRAND.muted};">${escapeHtml(row.label)}</div>
<div style="margin-top:3px;font:600 14px/1.5 ${FONT};color:${BRAND.fg};">${escapeHtml(row.value)}</div>
</td></tr>`;
    })
    .join("\n");

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.canvas}" style="margin:2px 0 22px;background-color:${BRAND.canvas};border:1px solid ${BRAND.line};border-radius:12px;">
${body}
</table>`;
}

function ctaBlock(cta: { label: string; url: string }): string {
  const href = safeHref(cta.url);
  const fallback = isHttpUrl(cta.url)
    ? `<p style="margin:12px 0 0;font:400 12px/1.65 ${FONT};color:${BRAND.muted};">If the button does not work, copy this link into your browser:<br><a href="${href}" style="color:${BRAND.brand};text-decoration:underline;word-break:break-all;">${escapeHtml(cta.url.trim())}</a></p>`
    : "";

  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0 0;">
<tr><td bgcolor="${BRAND.brand}" style="background-color:${BRAND.brand};border-radius:10px;">
<a href="${href}" style="display:inline-block;padding:13px 26px;border-radius:10px;background-color:${BRAND.brand};font:600 14px/1 ${FONT};color:${BRAND.brandInk};text-decoration:none;">${escapeHtml(cta.label)}</a>
</td></tr>
</table>
${fallback}`;
}

function noteBox(note: { title: string; text: string }): string {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0 0;">
<tr><td style="padding:13px 18px;background-color:${BRAND.canvas};border-left:3px solid ${BRAND.brand};border-radius:6px;">
<div style="font:600 10px/1.4 ${FONT};letter-spacing:0.14em;text-transform:uppercase;color:${BRAND.fg};">${escapeHtml(note.title)}</div>
<div style="margin-top:5px;font:400 13px/1.65 ${FONT};color:${BRAND.muted};">${escapeHtml(note.text)}</div>
</td></tr>
</table>`;
}

function headerBlock(chip: string): string {
  return `<tr><td bgcolor="${BRAND.dark}" style="background-color:${BRAND.dark};padding:20px 32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr>
<td style="vertical-align:middle;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0">
<tr>
<td width="32" height="32" bgcolor="${BRAND.brand}" style="width:32px;height:32px;border-radius:9px;text-align:center;vertical-align:middle;font:700 16px/32px ${FONT};color:${BRAND.brandInk};">P</td>
<td style="padding-left:12px;vertical-align:middle;">
<div style="font:600 17px/1.25 ${FONT};letter-spacing:-0.01em;color:${BRAND.surface};">${PRODUCT_NAME}</div>
<div style="font:400 11px/1.4 ${FONT};color:${BRAND.darkMuted};">by ${COMPANY_NAME}</div>
</td>
</tr>
</table>
</td>
<td align="right" style="vertical-align:middle;max-width:240px;font:600 9px/1.5 ${FONT};letter-spacing:0.16em;text-transform:uppercase;color:${BRAND.darkMuted};">${escapeHtml(chip)}</td>
</tr>
</table>
</td></tr>`;
}

function footerBlock(input: EmailLayout): string {
  const headline = input.workspaceName
    ? `${escapeHtml(input.workspaceName)} · ${PRODUCT_NAME}`
    : `${PRODUCT_NAME} · Compliance workbench`;
  const preferences = input.preferencesUrl
    ? `<div style="margin-top:10px;"><a href="${safeHref(input.preferencesUrl)}" style="color:${BRAND.support};text-decoration:underline;">Manage email preferences</a></div>`
    : "";

  return `<tr><td bgcolor="${BRAND.darkSurface}" style="background-color:${BRAND.darkSurface};padding:24px 32px;">
<div style="font:600 12px/1.5 ${FONT};letter-spacing:0.04em;color:${BRAND.darkInk};">${headline}</div>
<div style="margin-top:8px;font:400 12px/1.65 ${FONT};color:${BRAND.darkMuted};">${escapeHtml(input.reason)}</div>
${preferences}
<div style="margin-top:14px;padding-top:14px;border-top:1px solid ${BRAND.darkLine};font:400 11px/1.65 ${FONT};color:${BRAND.darkMuted};">${escapeHtml(SECURITY_LINE)}</div>
<div style="margin-top:8px;font:400 11px/1.65 ${FONT};color:${BRAND.darkMuted};">© ${YEAR} ${COMPANY_NAME} Technologies. ${PRODUCT_NAME} is a compliance workbench, not a publisher of record.</div>
</td></tr>`;
}

function htmlDocument(input: EmailLayout): string {
  const spoiler = "&#8199;&zwnj;".repeat(30);
  const rows = input.rows && input.rows.length > 0 ? detailsCard(input.rows) : "";
  const cta = input.cta ? ctaBlock(input.cta) : "";
  const note = input.note ? noteBox(input.note) : "";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light">
<title>${escapeHtml(input.heading)}</title>
<!--[if mso]><style>body,table,td,p,a,div{font-family:${FONT} !important;}</style><![endif]-->
</head>
<body style="margin:0;padding:0;width:100%;background-color:${BRAND.canvas};-webkit-text-size-adjust:100%;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(input.preview)}${spoiler}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.canvas}" style="background-color:${BRAND.canvas};">
<tr><td align="center" style="padding:36px 16px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;background-color:${BRAND.surface};border:1px solid ${BRAND.line};border-radius:16px;overflow:hidden;">
${headerBlock(input.chip)}
<tr><td style="padding:30px 32px 32px;">
<div style="margin:0 0 10px;font:600 10px/1.4 ${FONT};letter-spacing:0.18em;text-transform:uppercase;color:${BRAND.brand};">${escapeHtml(input.eyebrow)}</div>
<h1 style="margin:0 0 16px;font:600 24px/1.3 ${FONT};letter-spacing:-0.02em;color:${BRAND.fg};">${escapeHtml(input.heading)}</h1>
${input.body.map((part) => part.html).join("\n")}
${rows}
${cta}
${note}
</td></tr>
${footerBlock(input)}
</table>
</td></tr>
</table>
</body>
</html>`;
}

function textDocument(input: EmailLayout): string {
  const lines: string[] = [input.eyebrow.toUpperCase(), input.heading, ""];

  for (const part of input.body) {
    lines.push(part.text, "");
  }
  if (input.rows && input.rows.length > 0) {
    for (const row of input.rows) {
      lines.push(`${row.label}: ${row.value}`);
    }
    lines.push("");
  }
  if (input.cta) {
    lines.push(`${input.cta.label}: ${input.cta.url.trim()}`, "");
  }
  if (input.note) {
    lines.push(input.note.title, input.note.text, "");
  }

  lines.push("--");
  if (input.workspaceName) {
    lines.push(`${input.workspaceName} · ${PRODUCT_NAME}`);
  }
  lines.push(input.reason);
  if (input.preferencesUrl) {
    lines.push(`Manage email preferences: ${input.preferencesUrl}`);
  }
  lines.push(SECURITY_LINE, `© ${YEAR} ${COMPANY_NAME} Technologies`);

  return `${lines.join("\n").trim()}\n`;
}

function renderLayout(input: EmailLayout): { html: string; text: string } {
  return { html: htmlDocument(input), text: textDocument(input) };
}

const PRODUCT_REASON =
  "You are receiving this because email notifications are enabled for your PolicyPulse workspace.";
const TRANSACTIONAL_REASON =
  "This transactional notice confirms a security-relevant change to your PolicyPulse account.";

type Renderers = {
  [K in EmailEvent]: (payload: EmailPayloads[K]) => RenderedEmail;
};

const renderers: Renderers = {
  welcome: ({ name, loginUrl }) => {
    const content = renderLayout({
      preview: `Your PolicyPulse workspace is ready, ${name}.`,
      chip: "Compliance workbench",
      eyebrow: "Account ready",
      heading: `Welcome, ${name}`,
      body: [
        paragraph(
          "Your PolicyPulse workspace is ready. Sign in to review the current compliance queue, inspect verified citations, and record board-ready decisions.",
        ),
      ],
      cta: { label: "Open PolicyPulse", url: loginUrl },
      note: {
        title: "First steps",
        text: "Open the workbench, review the seeded queue, and record your first review decision. Every decision is written to the workspace audit trail.",
      },
      reason: PRODUCT_REASON,
      preferencesUrl: preferencesFor(loginUrl),
    });

    return {
      subject: sanitizeHeader(`Welcome to ${PRODUCT_NAME}`),
      ...content,
    };
  },

  "workspace.invitation": ({ workspaceName, inviterName, acceptUrl, expiresInHours }) => {
    const content = renderLayout({
      preview: `${inviterName} invited you to ${workspaceName}.`,
      chip: workspaceName,
      eyebrow: "Workspace invitation",
      heading: `Join ${workspaceName}`,
      body: [
        paragraph(`${inviterName} invited you to ${workspaceName} on PolicyPulse.`),
        paragraph(`This invitation expires in ${expiresInHours} hours.`),
      ],
      rows: [
        { label: "Workspace", value: workspaceName },
        { label: "Invited by", value: inviterName },
        { label: "Expires", value: `${expiresInHours} hours` },
      ],
      cta: { label: "Accept invitation", url: acceptUrl },
      note: {
        title: "Before you accept",
        text: "Only accept this invitation if you recognize the sender. No workspace access is granted until you sign in and accept.",
      },
      reason: TRANSACTIONAL_REASON,
      workspaceName,
    });

    return {
      subject: sanitizeHeader(`You're invited to ${workspaceName}`),
      ...content,
    };
  },

  "member.role_changed": ({ workspaceName, role, changedByName, workspaceUrl }) => {
    const content = renderLayout({
      preview: `Your role in ${workspaceName} is now ${role}.`,
      chip: workspaceName,
      eyebrow: "Access change",
      heading: "Your access changed",
      body: [
        paragraph(`${changedByName} changed your role to ${role} in ${workspaceName}.`),
        paragraph(
          "Your new permissions take effect immediately across every workspace screen and API call.",
        ),
      ],
      rows: [
        { label: "Workspace", value: workspaceName },
        { label: "New role", value: role },
        { label: "Changed by", value: changedByName },
      ],
      cta: { label: "Open workspace", url: workspaceUrl },
      note: {
        title: "If you did not expect this change",
        text: "Contact your workspace owner. Every role change is recorded in the workspace audit trail.",
      },
      reason: TRANSACTIONAL_REASON,
      preferencesUrl: preferencesFor(workspaceUrl),
      workspaceName,
    });

    return {
      subject: sanitizeHeader(`Your role in ${workspaceName} changed`),
      ...content,
    };
  },

  "member.removed": ({ workspaceName, removedByName }) => {
    const content = renderLayout({
      preview: `You no longer have access to ${workspaceName}.`,
      chip: "Access removed",
      eyebrow: "Access removed",
      heading: "Your access was removed",
      body: [
        paragraph(`${removedByName} removed you from ${workspaceName}.`),
        paragraph(
          `You no longer have access to this workspace's circulars, policies, findings, or audit trail.`,
        ),
      ],
      rows: [
        { label: "Workspace", value: workspaceName },
        { label: "Removed by", value: removedByName },
      ],
      note: {
        title: "If this was unexpected",
        text: "Contact the workspace owner. Access changes are recorded in the workspace audit trail.",
      },
      reason: TRANSACTIONAL_REASON,
      workspaceName,
    });

    return {
      subject: sanitizeHeader(`You were removed from ${workspaceName}`),
      ...content,
    };
  },

  "password.reset": ({ name, resetUrl, expiresInMinutes }) => {
    const content = renderLayout({
      preview: `Choose a new password for your PolicyPulse account.`,
      chip: "Account security",
      eyebrow: "Account security",
      heading: "Reset your password",
      body: [
        paragraph(
          `Hi ${name}, use the button below to choose a new password for your PolicyPulse account.`,
        ),
        paragraph(`This link expires in ${expiresInMinutes} minutes.`),
      ],
      rows: [
        { label: "Account", value: name },
        { label: "Link expires", value: `${expiresInMinutes} minutes` },
      ],
      cta: { label: "Reset password", url: resetUrl },
      note: {
        title: "Didn't request this?",
        text: "Ignore this email and your password stays unchanged. PolicyPulse will never ask for your password by email.",
      },
      reason: TRANSACTIONAL_REASON,
    });

    return {
      subject: sanitizeHeader(`Reset your ${PRODUCT_NAME} password`),
      ...content,
    };
  },

  "notification.digest": ({ name, workspaceName, summary, workspaceUrl, preferencesUrl }) => {
    const content = renderLayout({
      preview: `Latest activity in ${workspaceName}.`,
      chip: workspaceName,
      eyebrow: "Activity digest",
      heading: `What changed in ${workspaceName}`,
      body: [
        paragraph(`Hi ${name}, here is the latest activity in ${workspaceName}.`),
        summaryPanel(summary),
      ],
      cta: { label: "Open workspace", url: workspaceUrl },
      reason: PRODUCT_REASON,
      preferencesUrl,
      workspaceName,
    });

    return {
      subject: sanitizeHeader(`${workspaceName} activity digest`),
      ...content,
    };
  },

  "finding.remediation_task": ({
    assigneeName,
    workspaceName,
    taskTitle,
    findingReference,
    dueDate,
    reviewerName,
    workspaceUrl,
    reviewApproved,
  }) => {
    const intro = reviewApproved
      ? `${reviewerName} approved a policy redline in ${workspaceName} and assigned you a remediation task.`
      : `${reviewerName} assigned you a remediation task in ${workspaceName}.`;
    const content = renderLayout({
      preview: `${taskTitle} is assigned to you. Target date ${dueDate}.`,
      chip: workspaceName,
      eyebrow: reviewApproved ? "Review approved · Task assigned" : "Task assigned",
      heading: "A remediation task is ready",
      body: [
        paragraph(`Hi ${assigneeName},`),
        paragraph(intro),
        paragraph(`${taskTitle}. Target date: ${dueDate}.`),
      ],
      rows: [
        { label: "Finding reference", value: findingReference },
        { label: "Workspace", value: workspaceName },
        { label: "Assigned by", value: reviewerName },
        { label: "Target date", value: dueDate },
      ],
      cta: { label: "Open finding", url: workspaceUrl },
      note: {
        title: "What happens next",
        text: "Review the clause citation, the drafted redline, and the audit trail. Approval in the workbench records your decision and does not publish a policy.",
      },
      reason: PRODUCT_REASON,
      preferencesUrl: preferencesFor(workspaceUrl),
      workspaceName,
    });

    return {
      subject: sanitizeHeader(`Remediation task: ${taskTitle}`),
      ...content,
    };
  },

  "watch.digest": ({
    name,
    workspaceName,
    newCirculars,
    revisions,
    newFindings,
    criticalOverdue,
    highOverdue,
    postureScore,
    postureBand,
    watchUrl,
    preferencesUrl,
  }) => {
    const content = renderLayout({
      preview: `${newCirculars} new circulars, ${newFindings} new findings this week.`,
      chip: workspaceName,
      eyebrow: "Weekly regulatory watch",
      heading: "Your weekly compliance digest",
      body: [paragraph(`Hi ${name}, here is this week's regulatory watch for ${workspaceName}.`)],
      rows: [
        { label: "New circulars ingested", value: String(newCirculars) },
        { label: "Revisions detected", value: String(revisions) },
        { label: "New findings", value: String(newFindings) },
        { label: "Overdue critical", value: String(criticalOverdue) },
        { label: "Overdue high", value: String(highOverdue) },
        { label: "Posture score", value: `${postureScore}/100 · ${postureBand}` },
      ],
      cta: { label: "Open regulatory watch", url: watchUrl },
      reason: PRODUCT_REASON,
      preferencesUrl,
      workspaceName,
    });

    return {
      subject: sanitizeHeader(`${workspaceName} weekly compliance digest`),
      ...content,
    };
  },

  "policy.check.alert": ({
    name,
    workspaceName,
    policyTitle,
    policyCode,
    result,
    summary,
    openFindings,
    critical,
    high,
    overdue,
    policyUrl,
    preferencesUrl,
  }) => {
    const content = renderLayout({
      preview: `${policyCode} returned ${result}.`,
      chip: workspaceName,
      eyebrow: "Compliance check alert",
      heading: `${policyTitle} needs attention`,
      body: [
        paragraph(
          `Hi ${name}, the latest compliance check on ${policyCode} in ${workspaceName} returned ${result}.`,
        ),
        paragraph(summary),
      ],
      rows: [
        { label: "Result", value: result },
        { label: "Open findings", value: String(openFindings) },
        { label: "Critical", value: String(critical) },
        { label: "High", value: String(high) },
        { label: "Overdue", value: String(overdue) },
      ],
      cta: { label: "Review policy", url: policyUrl },
      reason: PRODUCT_REASON,
      preferencesUrl,
      workspaceName,
    });

    return {
      subject: sanitizeHeader(`${policyCode} compliance check: ${result}`),
      ...content,
    };
  },

  "email.test": ({ name, mailboxEmail, workspaceName, appUrl }) => {
    const content = renderLayout({
      preview: "Your Gmail connection can send automated email.",
      chip: workspaceName,
      eyebrow: "Delivery test",
      heading: "Gmail sending works",
      body: [
        paragraph(
          `Hi ${name}, PolicyPulse sent this message through the Gmail mailbox connected to ${workspaceName}: ${mailboxEmail}.`,
        ),
        paragraph(
          "Access and refresh tokens are stored encrypted, refreshed automatically, and never exposed to the browser.",
        ),
      ],
      rows: [
        { label: "Sending mailbox", value: mailboxEmail },
        { label: "Workspace", value: workspaceName },
      ],
      cta: { label: "Open PolicyPulse", url: appUrl },
      reason: TRANSACTIONAL_REASON,
      preferencesUrl: preferencesFor(appUrl),
      workspaceName,
    });

    return {
      subject: sanitizeHeader("PolicyPulse Gmail test"),
      ...content,
    };
  },
};

export function renderEmail<K extends EmailEvent>(
  event: K,
  payload: EmailPayloads[K],
): RenderedEmail {
  const renderer = renderers[event] as (value: EmailPayloads[K]) => RenderedEmail;
  return renderer(payload);
}
