"use client";

import type { PeriodState } from "@weeklyreport/shared";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useId, useMemo } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { copyReportSearchParams } from "../../../../shared/lib/navigation/report-search-params";
import { LEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import type { ReportPeriod } from "../../../report-sections";
import { usePeriodListboxNav } from "./use-period-listbox-nav";

// The only routes that address a period as the trailing path segment.
const ADDRESSED_PERIOD_PATH = /^\/(?:reporter|head)\/report\/([^/]+)$/;

// The listbox's own open/highlight/keyboard surface, re-exported so the
// navigator's presentational pieces name one type instead of 12 props.
export type PeriodListboxNav = ReturnType<typeof usePeriodListboxNav>;

// Structured option fields (not a flattened label string) so archived/current
// markers can render as badges inside the custom listbox.
interface PeriodListboxOption {
  readonly id: string;
  readonly dateRange: string;
  readonly shortDateRange?: string | undefined;
  readonly isCurrent: boolean;
  readonly periodState?: PeriodState | undefined;
  readonly archived: boolean;
  readonly submitted: boolean;
}

export function periodLabel(
  period: {
    readonly dateRange: string;
    readonly isCurrent: boolean;
    readonly periodState?: PeriodState | undefined;
  },
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "leadPeriod");
  if (period.isCurrent) return t("nav.currentLabel", { range: period.dateRange });
  if (period.periodState === "scheduled") {
    return t("nav.scheduledLabel", { range: period.dateRange });
  }
  return period.dateRange;
}

export interface PeriodNavigatorSelection {
  readonly selectedPeriod: ReportPeriod | undefined;
  readonly options: readonly PeriodListboxOption[];
  readonly hasPrev: boolean;
  readonly hasNext: boolean;
  readonly goPrev: () => void;
  readonly goNext: () => void;
  readonly goTo: (periodId: string) => void;
}

interface PeriodNavigatorArgs {
  readonly periods: readonly ReportPeriod[];
  readonly currentPeriodId: string | undefined;
  readonly urlBuilder: ((periodId: string) => string) | undefined;
  readonly selectedSubmitted: boolean;
}

function toPeriodOptions(
  periods: readonly ReportPeriod[],
  selectedSubmitted: boolean,
  selectedPeriodId: string | undefined,
): PeriodListboxOption[] {
  return periods.map((p) => ({
    id: p.id,
    dateRange: p.dateRange,
    ...(p.shortDateRange === undefined ? {} : { shortDateRange: p.shortDateRange }),
    isCurrent: p.isCurrent,
    ...(p.periodState === undefined ? {} : { periodState: p.periodState }),
    archived: p.archived ?? false,
    submitted: selectedSubmitted && p.id === selectedPeriodId,
  }));
}

// Path-based inference for lead and head callers that do not pass the
// addressed period id explicitly.
function usePathReportId(currentPeriodId: string | undefined): string | null {
  const pathname = usePathname();
  return useMemo(() => {
    if (currentPeriodId !== undefined || !pathname) return null;
    return ADDRESSED_PERIOD_PATH.exec(pathname)?.[1] ?? null;
  }, [currentPeriodId, pathname]);
}

function useNavigateTo(urlBuilder: ((periodId: string) => string) | undefined) {
  const router = useRouter();
  const searchParams = useSearchParams();
  return useCallback(
    (periodId: string) => {
      if (urlBuilder) {
        router.push(urlBuilder(periodId));
        return;
      }
      // Default: lead path-segment URLs — bookmarkable, back-button-friendly.
      const next = copyReportSearchParams(searchParams);
      const query = next.toString();
      const suffix = query ? `?${query}` : "";
      router.push(`${LEAD_REPORT_ROUTE}/${periodId}${suffix}`);
    },
    [router, searchParams, urlBuilder],
  );
}

interface PeriodSelectionState {
  readonly currentIndex: number;
  readonly selectedPeriod: ReportPeriod | undefined;
  readonly options: readonly PeriodListboxOption[];
  readonly hasPrev: boolean;
  readonly hasNext: boolean;
}

// Periods are ordered newest-first, so "previous" walks up the index.
function usePeriodSelection({
  periods,
  currentPeriodId,
  selectedSubmitted,
}: Omit<PeriodNavigatorArgs, "urlBuilder">): PeriodSelectionState {
  const pathReportId = usePathReportId(currentPeriodId);

  const currentIndex = useMemo(() => {
    const resolvedPeriodId = currentPeriodId ?? pathReportId;
    if (!resolvedPeriodId) return 0; // default to first (current) period
    const index = periods.findIndex((period) => period.id === resolvedPeriodId);
    return index !== -1 ? index : 0;
  }, [currentPeriodId, pathReportId, periods]);

  const selectedPeriod = periods.at(currentIndex);
  const options = useMemo(
    () => toPeriodOptions(periods, selectedSubmitted, selectedPeriod?.id),
    [periods, selectedSubmitted, selectedPeriod?.id],
  );

  return {
    currentIndex,
    selectedPeriod,
    options,
    hasPrev: currentIndex < periods.length - 1,
    hasNext: currentIndex > 0,
  };
}

function neighbourNavigation(
  periods: readonly ReportPeriod[],
  { currentIndex, hasPrev, hasNext }: PeriodSelectionState,
  navigateTo: (periodId: string) => void,
) {
  function goPrev() {
    const prev = periods.at(currentIndex + 1);
    if (hasPrev && prev) navigateTo(prev.id);
  }

  function goNext() {
    const next = periods.at(currentIndex - 1);
    if (hasNext && next) navigateTo(next.id);
  }

  return { goPrev, goNext };
}

interface PeriodNavigatorState {
  selection: PeriodNavigatorSelection;
  listbox: PeriodListboxNav;
}

// Period state for PeriodNavigator: which period is addressed, the listbox
// option models, and the two ways a neighbouring period is reached.
export function usePeriodNavigator({
  periods,
  currentPeriodId,
  urlBuilder,
  selectedSubmitted,
}: PeriodNavigatorArgs): PeriodNavigatorState {
  // per-instance scoped listbox/option ids, so two navigators on one page
  // never collide on the DOM ids that aria-controls / aria-activedescendant
  // reference (see usePeriodListboxNav).
  const instanceId = useId();
  const state = usePeriodSelection({ periods, currentPeriodId, selectedSubmitted });
  const { currentIndex, selectedPeriod, options, hasPrev, hasNext } = state;
  const navigateTo = useNavigateTo(urlBuilder);
  const { goPrev, goNext } = neighbourNavigation(periods, state, navigateTo);
  const listbox = usePeriodListboxNav({
    instanceId,
    currentIndex,
    periodOptionIds: useMemo(() => options.map((o) => o.id), [options]),
    selectedPeriodId: selectedPeriod?.id,
    navigateTo,
    onPrev: goPrev,
    onNext: goNext,
  });

  return {
    selection: { selectedPeriod, options, hasPrev, hasNext, goPrev, goNext, goTo: navigateTo },
    listbox,
  };
}
