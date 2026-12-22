"use client";

import {
  formatOrganizationMoment,
  type PeriodListItem,
  type PeriodState,
} from "@weeklyreport/shared";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import {
  formatPeriodRangeWithYear,
  formatWeekLabel,
} from "../../../../shared/lib/format/format-date";
import { ActionIconRow, type PeriodActionHandlers } from "./periods-action-icon-row";

export interface PeriodTableProps extends PeriodActionHandlers {
  readonly rows: readonly PeriodListItem[];
  readonly testIdPrefix: "active" | "archive";
  /** Deadlines are shown on the organization's clock. */
  readonly timeZone: string;
}

function PeriodTableHeaderRow() {
  const t = useTranslations("adminPeriod");
  const headings = [
    t("table.colPeriod"),
    t("table.colState"),
    t("table.colProgress"),
    t("table.colDeadline"),
  ];
  return (
    <tr className="border-b border-[var(--color-border)] bg-[var(--color-background)]">
      {headings.map((heading) => (
        <th key={heading} className="px-4 py-3 font-semibold text-[var(--color-foreground)]">
          {heading}
        </th>
      ))}
      <th className="px-4 py-3 text-right font-semibold text-[var(--color-foreground)]">
        {t("table.colActions")}
      </th>
    </tr>
  );
}

export function PeriodTable({
  rows,
  testIdPrefix,
  timeZone,
  ...actions
}: PeriodTableProps): JSX.Element {
  return (
    <div
      className="overflow-x-auto rounded-[var(--radius)] border border-[var(--color-border)]"
      data-testid={`periods-${testIdPrefix}-table`}
    >
      <table className="w-full table-fixed text-left text-sm sm:table-auto">
        <thead className="sr-only sm:not-sr-only">
          <PeriodTableHeaderRow />
        </thead>
        <tbody className="block sm:table-row-group">
          {rows.map((row) => (
            <PeriodRow
              key={row.id}
              row={row}
              testIdPrefix={testIdPrefix}
              timeZone={timeZone}
              {...actions}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

// State pill plus the "reopened" marker — the only cell with two signals.
function PeriodStateCell({ row }: { readonly row: PeriodListItem }) {
  const t = useTranslations("adminPeriod");
  return (
    <td className="min-w-0 px-3 py-1 sm:px-4 sm:py-3">
      <span className="mb-1 block text-xs font-semibold text-[var(--color-muted-foreground)] sm:hidden">
        {t("table.colState")}
      </span>
      <StateBadge state={row.periodState} />
      {row.periodStatus === "reopened" && (
        <span
          className="mt-1 inline-flex items-center rounded-[var(--radius-pill)] px-2 py-0.5 text-xs font-semibold uppercase sm:ml-2 sm:mt-0"
          style={{
            backgroundColor: CHIP_TONE.amber.bg,
            color: CHIP_TONE.amber.text,
          }}
          data-testid={`periods-row-${row.id}-reopened-badge`}
        >
          {t("table.reopenedBadge")}
        </span>
      )}
    </td>
  );
}

function PeriodRow({
  row,
  testIdPrefix,
  timeZone,
  ...actions
}: {
  readonly row: PeriodListItem;
} & Omit<PeriodTableProps, "rows">) {
  const t = useTranslations("adminPeriod");
  const locale = useAppLocale();
  return (
    <tr
      data-testid={`periods-${testIdPrefix}-row-${row.id}`}
      data-period-state={row.periodState}
      className="grid grid-cols-2 gap-x-3 border-b border-[var(--color-border)] py-3 last:border-0 hover:bg-[var(--color-surface-hover)] sm:table-row sm:py-0"
    >
      <td className="col-span-2 min-w-0 px-3 py-1 font-medium text-[var(--color-foreground)] sm:min-w-48 sm:px-4 sm:py-3">
        <span className="block break-words">
          {row.weekLabel ?? formatWeekLabel(row.periodStart, locale)}
        </span>
        <span className="mt-1 block text-xs text-[var(--color-muted-foreground)]">
          {formatPeriodRangeWithYear(row.periodStart, row.periodEnd, locale)}
        </span>
      </td>
      <PeriodStateCell row={row} />
      <td className="min-w-0 px-3 py-1 sm:px-4 sm:py-3">
        <span className="mb-1 block text-xs font-semibold text-[var(--color-muted-foreground)] sm:hidden">
          {t("table.colProgress")}
        </span>
        <ProgressBadge submitted={row.submittedCount} total={row.totalCount} rowId={row.id} />
      </td>
      <td className="col-span-2 min-w-0 px-3 py-1 text-[var(--color-muted-foreground)] sm:px-4 sm:py-3">
        <span className="mb-1 block text-xs font-semibold sm:hidden">{t("table.colDeadline")}</span>
        {row.deadline === null
          ? t("table.noDeadline")
          : formatOrganizationMoment(row.deadline, timeZone, locale)}
      </td>
      <td className="col-span-2 min-w-0 px-3 pb-1 pt-3 text-left sm:px-4 sm:py-3 sm:text-right">
        <ActionIconRow row={row} {...actions} />
      </td>
    </tr>
  );
}

const CHIP_TONE = {
  neutral: {
    bg: "var(--color-period-scheduled-bg)",
    text: "var(--color-period-scheduled-fg)",
  },
  brand: { bg: "var(--color-success)", text: "var(--color-primary)" },
  violet: {
    bg: "var(--color-period-published-bg)",
    text: "var(--color-period-published-fg)",
  },
  muted: {
    bg: "var(--color-period-archived-bg)",
    text: "var(--color-period-archived-fg)",
  },
  amber: {
    bg: "var(--color-status-at-risk-bg)",
    text: "var(--color-status-at-risk-fg)",
  },
  red: {
    bg: "var(--color-status-blocked-bg)",
    text: "var(--color-destructive-emphasis)",
  },
} as const;

const STATE_BADGE_STYLES: Record<PeriodState, { bg: string; text: string }> = {
  scheduled: CHIP_TONE.neutral,
  open: CHIP_TONE.brand,
  published: CHIP_TONE.violet,
  archived: CHIP_TONE.muted,
};

function stateLabel(state: PeriodState, t: AppTranslator<"adminPeriod">): string {
  switch (state) {
    case "scheduled":
      return t("table.stateScheduled");
    case "open":
      return t("table.stateOpen");
    case "published":
      return t("table.statePublished");
    case "archived":
      return t("table.stateArchived");
  }
}

function StateBadge({ state }: { readonly state: PeriodState }) {
  const t = useTranslations("adminPeriod");
  const s = STATE_BADGE_STYLES[state];
  return (
    <span
      className="inline-flex items-center rounded-[var(--radius-pill)] px-2.5 py-0.5 text-xs font-semibold capitalize"
      style={{ backgroundColor: s.bg, color: s.text }}
      data-testid={`state-badge-${state}`}
    >
      {stateLabel(state, t)}
    </span>
  );
}

const PROGRESS_AMBER_THRESHOLD = 0.5;

const PROGRESS_TONE_STYLES = {
  success: CHIP_TONE.brand,
  amber: CHIP_TONE.amber,
  red: CHIP_TONE.red,
} as const;

function progressTone(ratio: number): "success" | "amber" | "red" {
  if (ratio >= 1) return "success";
  if (ratio >= PROGRESS_AMBER_THRESHOLD) return "amber";
  return "red";
}

// submitted/total with a 3-tier color scale for quick scan of lagging periods.
function ProgressBadge({
  submitted,
  total,
  rowId,
}: {
  readonly submitted: number;
  readonly total: number;
  readonly rowId: string;
}) {
  const t = useTranslations("adminPeriod");
  // Edge case: total === 0 happens for newly minted periods before the
  // auto-creator provisioned the per-lead sections. Show `—` so the row
  // doesn't claim "0/0 complete" — that would imply 100% and mislead.
  if (total === 0) {
    return (
      <span
        className="text-xs text-[var(--color-muted-foreground)]"
        data-testid={`periods-row-${rowId}-progress`}
      >
        —
      </span>
    );
  }
  const ratio = submitted / total;
  const tone = progressTone(ratio);
  const c = PROGRESS_TONE_STYLES[tone];
  const pending = total - submitted;
  const tooltipText =
    pending > 0
      ? t("table.progressPending", { submitted, total, pending })
      : t("table.progressAll", { total });
  return (
    <span
      className="inline-flex items-center rounded-[var(--radius-pill)] px-2 py-0.5 text-xs font-semibold"
      style={{ backgroundColor: c.bg, color: c.text }}
      data-testid={`periods-row-${rowId}-progress`}
      data-progress-tone={tone}
      title={tooltipText}
    >
      {submitted}/{total}
    </span>
  );
}
