import type { PeriodState } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import {
  formatPeriodRangeWithYear,
  formatWeekLabel,
} from "../../../../shared/lib/format/format-date";
import type { ReportPeriod } from "../status-overview-next-step/types";

// Navigation-only shape: these lists offer no fill-from and no submission
// marker, so sourceSectionId and isSubmitted stay ABSENT rather than being
// fabricated as "" / true (the ReportPeriod type marks both optional; the
// period-navigator's `leadSubmittedAt` is the only submission source).
export function toNavigationPeriod(args: {
  readonly id: string;
  readonly periodStart: Date | string;
  readonly periodEnd: Date | string;
  readonly archived: boolean;
  readonly isCurrent: boolean;
  readonly periodState?: PeriodState | undefined;
  readonly locale?: AppLocale | undefined;
}): ReportPeriod {
  const locale = args.locale ?? "en";
  return {
    id: args.id,
    periodStart: args.periodStart instanceof Date ? args.periodStart : new Date(args.periodStart),
    weekLabel: formatWeekLabel(args.periodStart, locale),
    dateRange: formatPeriodRangeWithYear(args.periodStart, args.periodEnd, locale),
    archived: args.archived,
    isCurrent: args.isCurrent,
    ...(args.periodState === undefined ? {} : { periodState: args.periodState }),
  };
}
