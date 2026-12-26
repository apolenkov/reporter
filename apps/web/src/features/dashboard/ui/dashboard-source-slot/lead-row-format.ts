import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import {
  formatRelativePast,
  type RelativePastOptions,
} from "../../../../shared/lib/format/format-date";
import { HEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import type { LeadInfo, LeadSignal } from "../../model/dashboard";

// The loading skeleton renders rows on this same grid so the loading state
// reserves the loaded queue's track geometry (dashboard-interaction-stability).
// A narrow card stacks the row: name and arrow, freshness, status with notes,
// then the record count with the action. A middle one takes two lines, a wide one
// puts everything in seven columns.
export const QUEUE_ROW_GRID_CLASS =
  "flex min-w-0 flex-wrap items-center gap-x-3 py-1.5 @min-[40rem]:@max-[60rem]:grid @min-[40rem]:@max-[60rem]:pb-3 @min-[40rem]:@max-[60rem]:grid-cols-[13rem_minmax(0,1fr)_auto_var(--touch-target-min)] @[60rem]:grid @[60rem]:min-h-13 @[60rem]:grid-cols-[13rem_11rem_10rem_minmax(0,1fr)_6.5rem_6.5rem_var(--touch-target-min)] @[60rem]:gap-x-3.5 @[60rem]:py-0.5";

// Where each cell goes on the two lines of the middle layout.
export const QUEUE_ROW_CELL_CLASS = {
  freshness: "@min-[40rem]:@max-[60rem]:col-start-2 @min-[40rem]:@max-[60rem]:row-start-1",
  status:
    "@min-[40rem]:@max-[60rem]:col-span-2 @min-[40rem]:@max-[60rem]:col-start-1 @min-[40rem]:@max-[60rem]:row-start-2",
  records:
    "@min-[40rem]:@max-[60rem]:col-span-2 @min-[40rem]:@max-[60rem]:col-start-3 @min-[40rem]:@max-[60rem]:row-start-2 @min-[40rem]:@max-[60rem]:justify-self-end",
  action: "@min-[40rem]:@max-[60rem]:col-start-3 @min-[40rem]:@max-[60rem]:row-start-1",
  toggle: "@min-[40rem]:@max-[60rem]:col-start-4 @min-[40rem]:@max-[60rem]:row-start-1",
} as const;

const STATUS_LABEL_KEYS = {
  submitted: "queue.statusSubmitted",
  draft: "queue.statusInProgress",
  pending: "queue.statusNotStarted",
} as const satisfies Record<LeadInfo["status"], string>;

export function leadStatusLabel(status: LeadInfo["status"], locale: AppLocale = "en"): string {
  return createTranslatorFor(locale, "headDashboard")(STATUS_LABEL_KEYS[status]);
}

export function freshnessLabel(
  lead: LeadInfo,
  options: Omit<RelativePastOptions, "now" | "variant"> & { readonly now?: Date | undefined },
): string {
  const { timeZone, locale = "en", now = new Date() } = options;
  const clock = { now, timeZone, locale, variant: "activity" } as const;
  const t = createTranslatorFor(locale, "headDashboard");
  if (lead.status === "submitted") {
    return lead.submittedAt
      ? t("queue.row.submitted", {
          time: formatRelativePast(lead.submittedAt, clock),
        })
      : t("queue.statusSubmitted");
  }
  if (lead.lastEditAt) {
    return t("queue.row.edited", { time: formatRelativePast(lead.lastEditAt, clock) });
  }
  return lead.isStale ? t("queue.noRecentEdit") : t("queue.noEditsYet");
}

export function contentSummary(lead: LeadInfo, locale: AppLocale = "en"): string {
  const t = createTranslatorFor(locale, "headDashboard");
  const productRecords = lead.reportContentCount ?? 0;
  const activityRecords = lead.activityCount ?? 0;
  const total = productRecords + activityRecords;
  return t("queue.contentSummary", { count: total });
}

export function signalLabel(signal: LeadSignal, locale: AppLocale = "en"): string {
  if (signal === "no-signal") {
    return createTranslatorFor(locale, "headDashboard")("queue.attentionNoSignal");
  }
  const tc = createTranslatorFor(locale, "common");
  if (signal === "blocked") return tc("statuses.blocked");
  if (signal === "at-risk") return tc("statuses.atRisk");
  return tc("statuses.onTrack");
}

export function reportHref(reportId: string, leadId: string): string {
  return `${HEAD_REPORT_ROUTE}/${encodeURIComponent(reportId)}?authorId=${encodeURIComponent(leadId)}`;
}
