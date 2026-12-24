import type { AnalyticsPeriod } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatPeriodRangeWithYear } from "../../../../shared/lib/format/format-date";
import { periodOmissionNote } from "../../../../shared/lib/format/record-omission-text";

function omissionEntry(
  period: AnalyticsPeriod | null,
  locale: ReturnType<typeof useAppLocale>,
): [string, string][] {
  if (period === null) return [];
  const note = periodOmissionNote(period.omissions, locale);
  if (note === null) return [];
  const range = formatPeriodRangeWithYear(period.periodStart, period.periodEnd, locale);
  return [[period.periodEnd, `${range}: ${note}`]];
}

// One line per period end: a period listed twice keeps a single note.
function omissionLines(
  periods: readonly (AnalyticsPeriod | null)[],
  locale: ReturnType<typeof useAppLocale>,
): Map<string, string> {
  return new Map(periods.flatMap((period) => omissionEntry(period, locale)));
}

/**
 * Names the periods whose statuses and risk counts leave out unfinished risks
 * and decisions. It stays beside an empty table too: no fact rows is not the
 * same as nothing left out.
 */
export function AnalyticsOmissionNotes({
  periods,
}: {
  readonly periods: readonly (AnalyticsPeriod | null)[];
}): JSX.Element | null {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  const lines = omissionLines(periods, locale);
  if (lines.size === 0) return null;
  return (
    <div
      role="note"
      aria-label={t("trends.omissionsAria")}
      className="mt-3 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-muted)] px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <p>{t("trends.omissionsHeading")}</p>
      <ul className="mt-1 list-disc pl-5">
        {[...lines].map(([key, line]) => (
          <li key={key}>{line}</li>
        ))}
      </ul>
    </div>
  );
}
