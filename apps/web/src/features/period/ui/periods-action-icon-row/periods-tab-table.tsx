"use client";

import {
  formatOrganizationMoment,
  type PeriodListItem,
  type PeriodState,
} from "@weeklyreport/shared";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import {
  Table,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@weeklyreport/ui/components/ui/data/table";
import Link from "next/link";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import {
  formatPeriodRangeWithYear,
  formatStoredWeekLabel,
} from "../../../../shared/lib/format/format-date";
import { HEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import { HintTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";
import { ActionIconRow, type PeriodActionHandlers } from "./periods-action-icon-row";

export interface PeriodTableProps extends PeriodActionHandlers {
  readonly rows: readonly PeriodListItem[];
  readonly testIdPrefix: "active" | "archive";
  /** Deadlines are shown on the organization's clock. */
  readonly timeZone: string;
  /** Injectable clock for progress tone; defaults to now. */
  readonly now?: Date | undefined;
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
    <TableRow className="last:border-b">
      {headings.map((heading) => (
        <TableHead key={heading} className="sm:max-lg:px-2">
          {heading}
        </TableHead>
      ))}
      <TableHead
        className="text-right sm:max-lg:px-2 sm:max-md:static sm:max-md:shadow-none"
        stickyEnd
      >
        {t("table.colActions")}
      </TableHead>
    </TableRow>
  );
}

export function PeriodTable(props: PeriodTableProps): JSX.Element {
  const { rows, testIdPrefix, timeZone, now, ...actions } = props;
  const t = useTranslations("adminPeriod");
  return (
    <Table
      label={t(`${testIdPrefix}.tableLabel`)}
      className="table-fixed sm:table-auto"
      data-testid={`periods-${testIdPrefix}-table`}
    >
      <TableHeader className="sr-only sm:not-sr-only">
        <PeriodTableHeaderRow />
      </TableHeader>
      <tbody className="block sm:table-row-group">
        {rows.map((row) => (
          <PeriodRow
            key={row.id}
            row={row}
            testIdPrefix={testIdPrefix}
            timeZone={timeZone}
            now={now}
            {...actions}
          />
        ))}
      </tbody>
    </Table>
  );
}

// State pill plus the "reopened" marker — the only cell with two signals.
function PeriodStateCell({ row }: { readonly row: PeriodListItem }) {
  const t = useTranslations("adminPeriod");
  return (
    <TableCell className="align-middle min-w-0 px-3 py-1 sm:px-4 sm:py-3 sm:max-lg:px-2">
      <span className="mb-1 block text-xs font-semibold text-[var(--color-muted-foreground)] sm:hidden">
        {t("table.colState")}
      </span>
      <StateBadge state={row.periodState} />
      {row.periodStatus === "reopened" && (
        <Badge
          tone="plain"
          className="mt-1 px-2 uppercase sm:ml-2 sm:mt-0"
          style={{
            backgroundColor: CHIP_TONE.amber.bg,
            color: CHIP_TONE.amber.text,
          }}
          data-testid={`periods-row-${row.id}-reopened-badge`}
        >
          {t("table.reopenedBadge")}
        </Badge>
      )}
    </TableCell>
  );
}

interface PeriodRowProps extends Omit<PeriodTableProps, "rows"> {
  readonly row: PeriodListItem;
}

function CellCaption({ children }: { readonly children: string }) {
  return (
    <span className="mb-1 block text-xs font-semibold text-[var(--color-muted-foreground)] sm:hidden">
      {children}
    </span>
  );
}

function PeriodNameCell({ row }: { readonly row: PeriodListItem }) {
  const locale = useAppLocale();
  const t = useTranslations("adminPeriod");
  const week = formatStoredWeekLabel(row.periodStart, row.weekLabel, locale);
  const range = formatPeriodRangeWithYear(row.periodStart, row.periodEnd, locale);
  return (
    <TableCell className="align-middle col-span-full min-w-0 px-3 py-1 font-medium text-[var(--color-foreground)] sm:px-4 sm:py-3 sm:max-lg:px-2 lg:min-w-48">
      {row.periodState === "open" && row.submittedCount < row.totalCount ? (
        <Link
          href={`${HEAD_REPORT_ROUTE}/${encodeURIComponent(row.id)}`}
          prefetch={false}
          aria-label={t("table.openReportAria", { week, range })}
          className="block break-words rounded-sm underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
        >
          {week}
        </Link>
      ) : (
        <span className="block break-words">{week}</span>
      )}
      <span className="mt-1 block text-xs text-[var(--color-muted-foreground)]">{range}</span>
    </TableCell>
  );
}

function PeriodDeadlineCell({
  row,
  timeZone,
}: {
  readonly row: PeriodListItem;
  readonly timeZone: string;
}) {
  const t = useTranslations("adminPeriod");
  const locale = useAppLocale();
  return (
    <TableCell className="align-middle col-span-full min-w-0 px-3 py-1 text-[var(--color-muted-foreground)] sm:px-4 sm:py-3 sm:max-lg:px-2 lg:whitespace-nowrap">
      <span className="mb-1 block text-xs font-semibold sm:hidden">{t("table.colDeadline")}</span>
      {row.deadline === null
        ? t("table.noDeadline")
        : formatOrganizationMoment(row.deadline, timeZone, locale)}
    </TableCell>
  );
}

function PeriodRow({ row, testIdPrefix, timeZone, now, ...actions }: PeriodRowProps) {
  const t = useTranslations("adminPeriod");
  return (
    <TableRow
      data-testid={`periods-${testIdPrefix}-row-${row.id}`}
      data-period-state={row.periodState}
      className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] gap-x-3 py-3 hover:bg-[var(--color-surface-hover)] sm:table-row sm:py-0"
    >
      <PeriodNameCell row={row} />
      <PeriodStateCell row={row} />
      <TableCell className="align-middle min-w-0 px-3 py-1 sm:px-4 sm:py-3 sm:max-lg:px-2">
        <CellCaption>{t("table.colProgress")}</CellCaption>
        <ProgressBadge row={row} now={now ?? new Date()} />
      </TableCell>
      <PeriodDeadlineCell row={row} timeZone={timeZone} />
      <TableCell
        stickyEnd
        className="align-middle col-span-full min-w-0 px-3 pb-1 pt-3 text-left sm:px-4 sm:py-3 sm:text-right sm:max-lg:px-2 sm:max-md:static sm:max-md:shadow-none"
      >
        <ActionIconRow row={row} {...actions} />
      </TableCell>
    </TableRow>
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
    <Badge
      tone="plain"
      className="capitalize"
      style={{ backgroundColor: s.bg, color: s.text }}
      data-testid={`state-badge-${state}`}
    >
      {stateLabel(state, t)}
    </Badge>
  );
}

const ONE_DAY_MS = 86_400_000;

const PROGRESS_TONE_STYLES = {
  neutral: CHIP_TONE.neutral,
  success: CHIP_TONE.brand,
  amber: CHIP_TONE.amber,
  red: CHIP_TONE.red,
} as const;

function progressTone(row: PeriodListItem, now: Date): keyof typeof PROGRESS_TONE_STYLES {
  if (row.periodState === "scheduled") return "neutral";
  if (row.submittedCount >= row.totalCount) return "success";
  if (row.periodState === "archived" || row.deadline === null) return "neutral";
  const remaining = row.deadline.getTime() - now.getTime();
  if (remaining <= 0) return "red";
  if (remaining <= ONE_DAY_MS) return "amber";
  return "neutral";
}

function NoProgress({ rowId }: { readonly rowId: string }) {
  return (
    <span
      className="text-xs text-[var(--color-muted-foreground)]"
      data-testid={`periods-row-${rowId}-progress`}
    >
      —
    </span>
  );
}

function progressTooltip(row: PeriodListItem, t: AppTranslator<"adminPeriod">): string {
  const pending = row.totalCount - row.submittedCount;
  return pending > 0
    ? t("table.progressPending", {
        submitted: row.submittedCount,
        total: row.totalCount,
        pending,
      })
    : t("table.progressAll", { total: row.totalCount });
}

// submitted/total with a deadline-aware tone: neutral before the last day,
// amber during the last day, red only after the deadline, never for scheduled.
function ProgressBadge({ row, now }: { readonly row: PeriodListItem; readonly now: Date }) {
  const t = useTranslations("adminPeriod");
  // Edge case: total === 0 happens for newly minted periods before the
  // auto-creator provisioned the per-lead sections. Show `—` so the row
  // doesn't claim "0/0 complete" — that would imply 100% and mislead.
  if (row.totalCount === 0) return <NoProgress rowId={row.id} />;
  const tone = progressTone(row, now);
  const c = PROGRESS_TONE_STYLES[tone];
  const label =
    row.periodState === "scheduled"
      ? t("table.progressNotStarted")
      : `${row.submittedCount}/${row.totalCount}`;
  return (
    <HintTooltip content={progressTooltip(row, t)}>
      <Badge
        tone="plain"
        className="px-2"
        style={{ backgroundColor: c.bg, color: c.text }}
        data-testid={`periods-row-${row.id}-progress`}
        data-progress-tone={tone}
      >
        {label}
      </Badge>
    </HintTooltip>
  );
}
