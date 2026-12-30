"use client";

import type { RecordOmissionSummary, ReportSectionReadModel } from "@weeklyreport/shared";
import { useMemo } from "react";

import { useAppLocale } from "../../../../i18n/provider";
import {
  type CrossAuthorContentRow,
  mapLeadFormData,
  type MappedLeadForm,
} from "../../../report-sections";
import { type SectionSlideModel } from "../../model/section-slide-contracts";
import {
  useLeadDeckPeriod,
  useLeadDeckRequest,
  useLeadDeckSlides,
  useLeadSlideSectionQueries,
} from "../slide-layout/use-lead-slides-data-helpers";
import {
  isLeadSlidesLoading,
  type LeadSlidesStale,
  leadSlidesStale,
  retryLeadSlides,
} from "./lead-slides-read-status";

interface UseLeadSlidesDataArgs {
  readonly initialReportId: string | null;
  readonly foreignContent: readonly CrossAuthorContentRow[] | undefined;
  readonly foreignContentPending: boolean;
  readonly visibilityMode: "mine" | "everyone";
  readonly visibilityHydrated: boolean;
}

interface LeadSlidesData {
  readonly inReportMode: boolean;
  readonly targetReportId: string;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly stale: LeadSlidesStale | null;
  readonly slides: readonly SectionSlideModel[];
  readonly section: ReportSectionReadModel | null;
  readonly formData: MappedLeadForm | null;
  readonly canInlineEdit: boolean;
  readonly refetchSection: () => Promise<unknown>;
  readonly isRetrying: boolean;
  readonly retry: () => void;
  /** What another author's deck leaves out; absent on the reader's own deck. */
  readonly recordOmissions: RecordOmissionSummary | undefined;
}

function canEditInlineRecord({
  targetReportId,
  isOwnDeck,
  formData,
}: {
  readonly targetReportId: string;
  readonly isOwnDeck: boolean;
  readonly formData: MappedLeadForm | null;
}): boolean {
  return targetReportId !== "" && isOwnDeck && formData !== null && !formData.readOnly;
}

function useMappedLeadForm(
  byPeriod: Parameters<typeof mapLeadFormData>[0]["byPeriod"] | undefined,
  history: Parameters<typeof mapLeadFormData>[0]["history"] | undefined,
): MappedLeadForm | null {
  const locale = useAppLocale();
  return useMemo(() => {
    if (!byPeriod?.section) return null;
    return mapLeadFormData({
      active: byPeriod.section,
      byPeriod,
      history: history ?? [],
      locale,
    });
  }, [byPeriod, history, locale]);
}

function useLeadSlidesReads(args: UseLeadSlidesDataArgs) {
  const { foreignContent, visibilityHydrated } = args;
  const request = useLeadDeckRequest(args.initialReportId, args.visibilityMode);
  const period = useLeadDeckPeriod(request.requestedReportId);
  const queries = useLeadSlideSectionQueries(request, period.targetReportId);
  const slides = useLeadDeckSlides({
    byPeriodData: queries.byPeriodQ.data,
    crossAuthors: queries.crossAuthorsQ.data,
    foreignContent,
    isOwnDeck: request.isOwnDeck,
    currentUserId: request.currentUserId,
    isEveryone: request.isEveryone,
    visibilityHydrated,
  });
  const formData = useMappedLeadForm(queries.byPeriodQ.data, period.history);
  return { request, period, queries, slides, formData };
}

export function useLeadSlidesData(args: UseLeadSlidesDataArgs): LeadSlidesData {
  const { request, period, queries, slides, formData } = useLeadSlidesReads(args);
  const { byPeriodQ } = queries;
  const { targetReportId } = period;
  const { isOwnDeck } = request;

  return {
    inReportMode: request.inReportMode,
    targetReportId,
    isLoading: isLeadSlidesLoading(request, period, queries) || args.foreignContentPending,
    isError: period.isError || (byPeriodQ.isError && byPeriodQ.data === undefined),
    stale: leadSlidesStale(period, queries),
    slides,
    section: byPeriodQ.data?.editableSection ?? null,
    formData,
    canInlineEdit: canEditInlineRecord({ targetReportId, isOwnDeck, formData }),
    refetchSection: () => byPeriodQ.refetch({ throwOnError: true }),
    isRetrying: period.isFetching || byPeriodQ.isFetching,
    retry: () => {
      retryLeadSlides(request, period, queries);
    },
    recordOmissions: byPeriodQ.data?.recordOmissions,
  };
}
