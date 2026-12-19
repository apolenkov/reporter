"use client";

import type { MyHistoryEntry } from "@weeklyreport/shared";
import { DEFAULT_ORGANIZATION_IDENTITY } from "@weeklyreport/shared";
import { useContext, useEffect, useMemo, useState } from "react";

import { useAppLocale } from "../../../../../../i18n/provider";
import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import {
  formatPeriodRangeWithYear,
  formatWeekLabel,
} from "../../../../../../shared/lib/format/format-date";

interface UseLeadFormChromeInput {
  readonly pinnedReportId: string | undefined;
  readonly activeReportId: string | null;
  readonly byPeriodData: { section: { reportId: string } } | undefined;
  readonly history: readonly MyHistoryEntry[] | undefined;
}

function useLeadFormDocumentTitle({
  byPeriodData,
  history,
}: Pick<UseLeadFormChromeInput, "byPeriodData" | "history">) {
  const locale = useAppLocale();
  const titleBrand =
    useContext(SessionContext)?.organization?.fullName ?? DEFAULT_ORGANIZATION_IDENTITY.fullName;
  // Title from the history entry matching the loaded section so the tab
  // label matches the period dropdown; restored on unmount.
  const titleHistoryEntry = useMemo(() => {
    if (!byPeriodData?.section.reportId || !history) return null;
    return history.find((h) => h.reportId === byPeriodData.section.reportId) ?? null;
  }, [byPeriodData, history]);
  useEffect(() => {
    if (typeof document === "undefined") return;
    if (!titleHistoryEntry) return;
    const start = titleHistoryEntry.periodStart;
    const week = formatWeekLabel(start, locale);
    const range = formatPeriodRangeWithYear(start, titleHistoryEntry.periodEnd, locale);
    const previous = document.title;
    document.title = `${week}, ${range} · ${titleBrand}`;
    return () => {
      document.title = previous;
    };
  }, [titleHistoryEntry, titleBrand, locale]);
}

function useArchivePeriodVisibility({
  pinnedReportId,
  activeReportId,
  history,
}: Pick<UseLeadFormChromeInput, "pinnedReportId" | "activeReportId" | "history">) {
  // Manual archive toggle is paired with the period it was made on; other
  // periods fall back to auto-expand when the selected period is archived.
  const [archiveToggle, setArchiveToggle] = useState<{
    readonly periodId: string;
    readonly value: boolean;
  } | null>(null);
  const selectedPeriodId = pinnedReportId ?? activeReportId ?? null;
  const selectedHistoryPeriod = selectedPeriodId
    ? history?.find((entry) => entry.reportId === selectedPeriodId)
    : undefined;
  const showArchivePeriods =
    selectedPeriodId !== null && archiveToggle?.periodId === selectedPeriodId
      ? archiveToggle.value
      : selectedHistoryPeriod?.archived === true;
  const setShowArchivePeriods = (next: boolean) =>
    setArchiveToggle({ periodId: selectedPeriodId ?? "", value: next });

  return { selectedPeriodId, showArchivePeriods, setShowArchivePeriods };
}

// Mirrors the root metadata template and keeps archive visibility report-scoped.
export function useLeadFormChrome(input: UseLeadFormChromeInput): {
  selectedPeriodId: string | null;
  showArchivePeriods: boolean;
  setShowArchivePeriods: (next: boolean) => void;
} {
  useLeadFormDocumentTitle(input);
  return useArchivePeriodVisibility(input);
}
