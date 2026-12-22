import { formatOrganizationMoment, type OrganizationBrand } from "@weeklyreport/shared";

import { EMAIL_COPY, type EmailLocale } from "./email-copy";

interface DeadlineEmailProps {
  leadName: string;
  reportPeriod: string; // e.g. "2026-04-13 → 2026-04-19"
  deadlineIso: string;
  sectionUrl: string; // deep link to /lead/report
  organization: OrganizationBrand;
}

// Per-head late-leads digest; opt-out / timing / dedupe live on the scheduler path.
interface EscalationEmailProps {
  headName: string;
  cycleDate: string; // YYYY-MM-DD UTC
  reportPeriod: string; // e.g. "2026-04-13 → 2026-04-19"
  lateLeads: readonly {
    readonly leadName: string;
    readonly sectionTitle: string;
    readonly deadlineIso: string;
  }[];
  organization: OrganizationBrand;
}

// Multipart subject+html+text — spam filters score multipart over HTML-only.
export type EmailRenderInput =
  | { kind: "deadline"; props: DeadlineEmailProps }
  | { kind: "escalation"; props: EscalationEmailProps };

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

// Every interpolated value — names, periods, URLs, titles — passes through
// here: the recipient's mail client renders this HTML.
const escapeHtml = (value: string): string =>
  value.replaceAll(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);

interface EmailRenderOptions {
  readonly locale: EmailLocale;
  /** IANA zone of the organization; every deadline is written on its clock. */
  readonly timeZone: string;
}

const formatDeadline = (iso: string, { locale, timeZone }: EmailRenderOptions): string =>
  formatOrganizationMoment(new Date(iso), timeZone, locale);

const ISO_DAY = String.raw`\d{4}-\d{2}-\d{2}`;
const ISO_DAYS_PATTERN = new RegExp(`^(?<start>${ISO_DAY})(?: → (?<end>${ISO_DAY}))?$`, "u");

// Reminders store calendar days as "2026-04-19" and periods as
// "2026-04-13 → 2026-04-19"; a label of any other shape is shown as stored.
// Intl joins a Russian range with an em dash and abbreviates "year" after it.
function formatDays(label: string, locale: EmailLocale): string {
  const { start, end = start } = ISO_DAYS_PATTERN.exec(label)?.groups ?? {};
  if (start === undefined || end === undefined) return label;
  return new Intl.DateTimeFormat(locale === "en" ? "en-US" : "ru-RU", {
    dateStyle: "long",
    timeZone: "UTC",
  })
    .formatRange(new Date(start), new Date(end))
    .replaceAll("—", "–")
    .replaceAll(/\sг\./gu, "");
}

// Hidden inbox preview text (what react-email's <Preview> emitted).
const page = (locale: EmailLocale, title: string, body: string): string =>
  [
    `<!DOCTYPE html><html lang="${locale}"><head><meta charset="UTF-8"><title>${escapeHtml(title)}</title></head>`,
    `<body style="background-color:#f9fafb;font-family:sans-serif"><div style="display:none;overflow:hidden;line-height:1px;opacity:0;max-height:0;max-width:0">${escapeHtml(title)}</div>`,
    `<div style="max-width:36rem;margin:0 auto;background-color:#ffffff;padding:2rem;border-radius:0.5rem">${body}</div></body></html>`,
  ].join("");

// Only web links may reach an href; anything else is a caller bug, not
// something to silently rewrite.
const safeHref = (url: string): string => {
  const { protocol } = new URL(url);
  if (protocol !== "http:" && protocol !== "https:") {
    throw new Error(`Email link must be http(s), got ${protocol}`);
  }
  return escapeHtml(url);
};

const footerHtml = ({ shortName, fullName }: OrganizationBrand, locale: EmailLocale): string =>
  `<p style="font-size:0.875rem;color:#6a7282">${escapeHtml(shortName)} — ${escapeHtml(EMAIL_COPY[locale].footer(fullName))}.</p>`;

const footerText = ({ shortName, fullName }: OrganizationBrand, locale: EmailLocale): string =>
  `— ${shortName} (${EMAIL_COPY[locale].footer(fullName)})`;

function renderDeadline(props: DeadlineEmailProps, options: EmailRenderOptions): RenderedEmail {
  const { leadName, deadlineIso, sectionUrl, organization } = props;
  const { locale } = options;
  const reportPeriod = formatDays(props.reportPeriod, locale);
  const copy = EMAIL_COPY[locale].deadline;
  const body = copy.body({
    leadName,
    reportPeriod,
    deadline: formatDeadline(deadlineIso, options),
  });
  const html = page(
    locale,
    copy.title,
    [
      `<h1 style="font-size:1.25rem;color:#101828">${escapeHtml(copy.heading(leadName))}</h1>`,
      `<p style="color:#364153">${escapeHtml(body)}</p>`,
      `<p><a href="${safeHref(sectionUrl)}" style="display:inline-block;background-color:#155dfc;color:#ffffff;padding:12px 20px;border-radius:0.25rem;text-decoration:none">${escapeHtml(copy.button)}</a></p>`,
      footerHtml(organization, locale),
    ].join(""),
  );
  const text = [
    copy.greeting(leadName),
    "",
    body,
    "",
    `${copy.link}: ${sectionUrl}`,
    "",
    footerText(organization, locale),
  ].join("\n");
  // Subject prefixes the org `shortName` so the recipient's inbox folder
  // rules can grep on the brand without parsing the long-form name.
  return { subject: `[${organization.shortName}] ${copy.subject(reportPeriod)}`, html, text };
}

function renderEscalation(props: EscalationEmailProps, options: EmailRenderOptions): RenderedEmail {
  const { headName, organization } = props;
  const { locale } = options;
  const cycleDate = formatDays(props.cycleDate, locale);
  const reportPeriod = formatDays(props.reportPeriod, locale);
  const lateLeads = props.lateLeads.map((lead) => ({
    ...lead,
    deadline: formatDeadline(lead.deadlineIso, options),
  }));
  const copy = EMAIL_COPY[locale].escalation;
  const copyProps = { headName, cycleDate, reportPeriod, count: lateLeads.length };
  const body = copy.body(copyProps);
  const html = page(
    locale,
    copy.title(copyProps),
    [
      `<h1 style="font-size:1.25rem;color:#101828">${escapeHtml(copy.heading(cycleDate))}</h1>`,
      `<p style="color:#364153">${escapeHtml(copy.greeting(headName))}</p>`,
      `<p style="color:#364153">${escapeHtml(body)}</p>`,
      `<ul style="color:#1e2939">${lateLeads
        .map(
          (lead) =>
            `<li><strong>${escapeHtml(lead.leadName)}</strong> — ${escapeHtml(lead.sectionTitle)} (${escapeHtml(copy.item(lead.deadline))})</li>`,
        )
        .join("")}</ul>`,
      footerHtml(organization, locale),
    ].join(""),
  );
  const text = [
    copy.greeting(headName),
    "",
    body,
    "",
    ...lateLeads.map(
      (lead) => `  - ${lead.leadName} — ${lead.sectionTitle} (${copy.item(lead.deadline)})`,
    ),
    "",
    footerText(organization, locale),
  ].join("\n");
  return { subject: `[${organization.shortName}] ${copy.subject(copyProps)}`, html, text };
}

export function renderEmail(
  input: EmailRenderInput,
  options: EmailRenderOptions,
): Promise<RenderedEmail> {
  try {
    return Promise.resolve(
      input.kind === "deadline"
        ? renderDeadline(input.props, options)
        : renderEscalation(input.props, options),
    );
  } catch (error) {
    return Promise.reject(
      error instanceof Error ? error : new Error("Email render failed", { cause: error }),
    );
  }
}
