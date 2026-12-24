import { formatOrganizationMoment, type OrganizationBrand } from "@weeklyreport/shared";

import { EMAIL_COPY, type EmailLocale } from "./email-copy";
import {
  BRAND_GREEN,
  emailButton,
  emailDocument,
  emailHeading,
  emailMultilineText,
  emailText,
  escapeHtml,
  safeHref,
} from "./email-layout";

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
  reportPeriod: string; // e.g. "2026-04-13 → 2026-04-19"
  dashboardUrl?: string | undefined; // absent in executions stored before the links
  lateLeads: readonly {
    readonly leadName: string;
    readonly sectionTitle: string;
    readonly deadlineIso: string;
    readonly sectionUrl?: string | undefined; // deep link to the lead's section in the head report
  }[];
  organization: OrganizationBrand;
}

// Opt-in letter to the section lead after a changes_requested verdict.
interface ReturnedSectionEmailProps {
  leadName: string;
  reviewerName: string;
  reportPeriod: string; // e.g. "2026-04-13 → 2026-04-19"
  reason: string;
  sectionUrl: string; // deep link to /lead/report/<reportId>
  organization: OrganizationBrand;
}

// Multipart subject+html+text — spam filters score multipart over HTML-only.
export type EmailRenderInput =
  | { kind: "deadline"; props: DeadlineEmailProps }
  | { kind: "escalation"; props: EscalationEmailProps }
  | { kind: "returnedSection"; props: ReturnedSectionEmailProps };

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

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

const footerHtml = ({ shortName, fullName }: OrganizationBrand, locale: EmailLocale): string =>
  `<p class="email-muted" style="margin:20px 0 0;font-size:14px;line-height:1.4;color:#6a7282;overflow-wrap:anywhere">${escapeHtml(shortName)} — ${escapeHtml(EMAIL_COPY[locale].footer(fullName))}.</p>`;

const footerText = ({ shortName, fullName }: OrganizationBrand, locale: EmailLocale): string =>
  `— ${shortName} (${EMAIL_COPY[locale].footer(fullName)})`;

interface DeadlineTextParts {
  readonly greeting: string;
  readonly body: string;
  readonly link: string;
  readonly footer: string;
}

const deadlineText = ({ greeting, body, link, footer }: DeadlineTextParts): string =>
  [greeting, "", body, "", link, "", footer].join("\n");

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
  const html = emailDocument({
    locale,
    title: copy.title,
    body: [
      emailHeading(copy.heading(leadName)),
      emailText(body),
      emailButton(sectionUrl, copy.button),
      footerHtml(organization, locale),
    ].join(""),
  });
  const text = deadlineText({
    greeting: copy.greeting(leadName),
    body,
    link: `${copy.link}: ${sectionUrl}`,
    footer: footerText(organization, locale),
  });
  // Subject prefixes the org `shortName` so the recipient's inbox folder
  // rules can grep on the brand without parsing the long-form name.
  return { subject: `[${organization.shortName}] ${copy.subject(reportPeriod)}`, html, text };
}

function escalationLeadName({
  leadName,
  sectionUrl,
}: EscalationEmailProps["lateLeads"][number]): string {
  const name = escapeHtml(leadName);
  return sectionUrl === undefined
    ? `<strong>${name}</strong>`
    : `<a class="email-link" href="${safeHref(sectionUrl)}" style="color:${BRAND_GREEN};text-decoration:underline;overflow-wrap:anywhere">${name}</a>`;
}

function escalationLeadItem(
  lead: EscalationEmailProps["lateLeads"][number],
  itemLabel: string,
): string {
  return [
    '<li class="email-list" style="margin:0 0 8px;color:#1e2939;overflow-wrap:anywhere">',
    `${escalationLeadName(lead)} — ${escapeHtml(lead.sectionTitle)} (${escapeHtml(itemLabel)})`,
    "</li>",
  ].join("");
}

function escalationLeadText(
  { leadName, sectionTitle, sectionUrl }: EscalationEmailProps["lateLeads"][number],
  itemLabel: string,
): string {
  const line = `  - ${leadName} — ${sectionTitle} (${itemLabel})`;
  return sectionUrl === undefined ? line : `${line}: ${sectionUrl}`;
}

const withFormattedDeadlines = (
  lateLeads: EscalationEmailProps["lateLeads"],
  options: EmailRenderOptions,
) => lateLeads.map((lead) => ({ ...lead, deadline: formatDeadline(lead.deadlineIso, options) }));

interface EscalationTextParts {
  readonly greeting: string;
  readonly body: string;
  readonly leadLines: readonly string[];
  readonly dashboardLines: readonly string[];
  readonly footer: string;
}

const escalationText = (parts: EscalationTextParts): string =>
  [
    parts.greeting,
    "",
    parts.body,
    "",
    ...parts.leadLines,
    "",
    ...parts.dashboardLines,
    parts.footer,
  ].join("\n");

function renderEscalation(props: EscalationEmailProps, options: EmailRenderOptions): RenderedEmail {
  const { headName, organization, dashboardUrl } = props;
  const { locale } = options;
  const reportPeriod = formatDays(props.reportPeriod, locale);
  const lateLeads = withFormattedDeadlines(props.lateLeads, options);
  const copy = EMAIL_COPY[locale].escalation;
  const copyProps = { headName, reportPeriod, count: lateLeads.length };
  const body = copy.body(copyProps);
  const items = lateLeads.map((lead) => escalationLeadItem(lead, copy.item(lead.deadline)));
  const html = emailDocument({
    locale,
    title: copy.title(copyProps),
    body: [
      emailHeading(copy.heading(reportPeriod)),
      emailText(copy.greeting(headName)),
      emailText(body),
      `<ul class="email-list" style="margin:16px 0 0;padding-left:20px;color:#1e2939">${items.join("")}</ul>`,
      dashboardUrl === undefined ? "" : emailButton(dashboardUrl, copy.button),
      footerHtml(organization, locale),
    ].join(""),
  });
  const text = escalationText({
    greeting: copy.greeting(headName),
    body,
    leadLines: lateLeads.map((lead) => escalationLeadText(lead, copy.item(lead.deadline))),
    dashboardLines: dashboardUrl === undefined ? [] : [`${copy.button}: ${dashboardUrl}`, ""],
    footer: footerText(organization, locale),
  });
  return { subject: `[${organization.shortName}] ${copy.subject(copyProps)}`, html, text };
}

interface ReturnedSectionTextParts {
  readonly greeting: string;
  readonly body: string;
  readonly reason: string;
  readonly link: string;
  readonly footer: string;
}

const returnedSectionText = (parts: ReturnedSectionTextParts): string =>
  [parts.greeting, "", parts.body, "", parts.reason, "", parts.link, "", parts.footer].join("\n");

function renderReturnedSection(
  props: ReturnedSectionEmailProps,
  options: EmailRenderOptions,
): RenderedEmail {
  const { locale } = options;
  const reportPeriod = formatDays(props.reportPeriod, locale);
  const copy = EMAIL_COPY[locale].returnedSection;
  const body = copy.body({ reviewerName: props.reviewerName, reportPeriod });
  const html = emailDocument({
    locale,
    title: copy.title(reportPeriod),
    body: [
      emailHeading(copy.heading(reportPeriod)),
      emailText(copy.greeting(props.leadName)),
      emailText(body),
      emailMultilineText(`${copy.reasonLabel}: ${props.reason}`),
      emailButton(props.sectionUrl, copy.button),
      footerHtml(props.organization, locale),
    ].join(""),
  });
  const text = returnedSectionText({
    greeting: copy.greeting(props.leadName),
    body,
    reason: `${copy.reasonLabel}: ${props.reason}`,
    link: `${copy.link}: ${props.sectionUrl}`,
    footer: footerText(props.organization, locale),
  });
  return { subject: `[${props.organization.shortName}] ${copy.subject(reportPeriod)}`, html, text };
}

export function renderEmail(
  input: EmailRenderInput,
  options: EmailRenderOptions,
): Promise<RenderedEmail> {
  try {
    if (input.kind === "deadline") {
      return Promise.resolve(renderDeadline(input.props, options));
    }
    if (input.kind === "escalation") {
      return Promise.resolve(renderEscalation(input.props, options));
    }
    return Promise.resolve(renderReturnedSection(input.props, options));
  } catch (error) {
    return Promise.reject(
      error instanceof Error ? error : new Error("Email render failed", { cause: error }),
    );
  }
}
