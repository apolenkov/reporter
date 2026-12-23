import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import {
  formatRelativePast,
  type RelativePastOptions,
} from "../../../../shared/lib/format/format-date";
import type { LeadInfo, LeadSignal } from "../../model/dashboard";

// The loading skeleton renders rows on this same grid so the loading state
// reserves the loaded queue's track geometry (dashboard-interaction-stability).
// Below lg the row is a two-column card (identity | state) followed by one meta
// line and one action line; at lg the meta and action wrappers dissolve into the
// six desktop tracks.
export const QUEUE_ROW_GRID_CLASS =
  "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 p-3 sm:p-4 lg:grid lg:grid-cols-[minmax(8rem,1fr)_minmax(15rem,2fr)_minmax(6.5rem,0.7fr)_minmax(8rem,1fr)_var(--dashboard-summary-action-w)_var(--dashboard-summary-action-w)] lg:gap-3";

// The KPI loading skeleton uses these same grid and card classes so it
// reserves the loaded cards' geometry (dashboard-interaction-stability).
export const KPI_GRID_CLASS = "grid gap-3 sm:grid-cols-2 lg:grid-cols-3";
export const KPI_CARD_CLASS =
  "flex items-center rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] shadow-[var(--shadow-card-elevated)]";
// The risks card, the last one, fills the second row of the two-column grid.
export const RISKS_CARD_CLASS = `${KPI_CARD_CLASS} sm:col-span-2 lg:col-span-1`;

export const QUEUE_META_CLASS =
  "flex min-w-0 flex-wrap items-baseline gap-x-2 max-lg:w-full lg:contents";

export const QUEUE_ACTIONS_CLASS = "flex flex-wrap gap-2 max-lg:w-full lg:contents";

// The primary action fills the row on a phone; from sm it keeps its desktop track.
export const QUEUE_ACTION_CELL_CLASS = "max-sm:w-full w-[var(--dashboard-summary-action-w)]";

const STATUS_LABEL_KEYS = {
  submitted: "queue.statusSubmitted",
  draft: "queue.statusInProgress",
  pending: "queue.statusNotStarted",
} as const satisfies Record<LeadInfo["status"], string>;

export function leadStatusLabel(status: LeadInfo["status"], locale: AppLocale = "en"): string {
  return createTranslatorFor(locale, "headDashboard")(STATUS_LABEL_KEYS[status]);
}

export const STATUS_CLASSES: Readonly<Record<LeadInfo["status"], string>> = {
  submitted:
    "border-[var(--color-brand-accent)] bg-[var(--color-success)] text-[var(--color-primary)]",
  draft:
    "border-[var(--color-status-dot-at-risk)] bg-[var(--color-status-at-risk-bg)] text-[var(--color-status-at-risk-fg)]",
  pending:
    "border-[var(--color-border)] bg-[var(--color-muted)] text-[var(--color-muted-foreground)]",
};

export function freshnessLabel(
  lead: LeadInfo,
  options: Omit<RelativePastOptions, "now" | "variant"> & { readonly now?: Date | undefined },
): string {
  const { timeZone, locale = "en", now = new Date() } = options;
  const clock = { now, timeZone, locale, variant: "activity" } as const;
  const t = createTranslatorFor(locale, "headDashboard");
  if (lead.status === "submitted") {
    return lead.submittedAt
      ? t("queue.submittedAt", {
          time: formatRelativePast(lead.submittedAt, clock),
        })
      : t("queue.statusSubmitted");
  }
  if (lead.lastEditAt) {
    return t("queue.editedAt", { time: formatRelativePast(lead.lastEditAt, clock) });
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

export const SIGNAL_BADGE_CLASSES: Readonly<Record<LeadSignal, string>> = {
  blocked:
    "border-[var(--color-chip-blocked-border)] bg-[var(--color-status-blocked-bg)] text-[var(--color-destructive)]",
  "at-risk":
    "border-[var(--color-chip-at-risk-border)] bg-[var(--color-chip-at-risk-bg)] text-[var(--color-chip-at-risk-text)]",
  "on-track":
    "border-[var(--color-chip-on-track-border)] bg-[var(--color-chip-on-track-bg)] text-[var(--color-chip-on-track-text)]",
  "no-signal":
    "border-[var(--color-border)] bg-[var(--color-surface-muted)] text-[var(--color-muted-foreground)]",
};
