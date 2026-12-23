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

interface UseLeadSlidesDataArgs {
  readonly initialReportId: string | null;
  readonly foreignContent: readonly CrossAuthorContentRow[] | undefined;
  readonly foreignContentPending: boolean;
  readonly visibilityMode: "mine" | "everyone";
  readonly visibilityHydrated: boolean;
}

interface LeadSlidesStale {
  readonly updatedAt: number;
  readonly isRetrying: boolean;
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

export function useLeadSlidesData({
  initialReportId,
  foreignContent,
  foreignContentPending,
  visibilityMode,
  visibilityHydrated,
}: UseLeadSlidesDataArgs): LeadSlidesData {
  const request = useLeadDeckRequest(initialReportId, visibilityMode);
  const period = useLeadDeckPeriod(request.requestedReportId);
  const { targetReportId } = period;

  const queries = useLeadSlideSectionQueries(request, targetReportId);

  const slides = useLeadDeckSlides({
    byPeriodData: queries.byPeriodQ.data,
    crossAuthors: queries.crossAuthorsQ.data,
    foreignContent,
    isOwnDeck: request.isOwnDeck,
    isEveryone: request.isEveryone,
    visibilityHydrated,
  });
  const formData = useMappedLeadForm(queries.byPeriodQ.data, period.history);
  const failedReads = [
    ...period.staleReads,
    ...(queries.byPeriodQ.isError && queries.byPeriodQ.data !== undefined
      ? [{ updatedAt: queries.byPeriodQ.dataUpdatedAt, isFetching: queries.byPeriodQ.isFetching }]
      : []),
    ...(queries.crossAuthorsQ.isError && queries.crossAuthorsQ.data !== undefined
      ? [
          {
            updatedAt: queries.crossAuthorsQ.dataUpdatedAt,
            isFetching: queries.crossAuthorsQ.isFetching,
          },
        ]
      : []),
  ];
  const stale =
    failedReads.length === 0
      ? null
      : {
          updatedAt: Math.min(...failedReads.map((read) => read.updatedAt)),
          isRetrying: failedReads.some((read) => read.isFetching),
        };

  const refetchSection = () => queries.byPeriodQ.refetch({ throwOnError: true });
  const retry = () => {
    period.refetch();
    if (targetReportId !== "") {
      void refetchSection().catch(() => undefined);
      if (request.isOwnDeck) void queries.crossAuthorsQ.refetch();
    }
  };

  return {
    inReportMode: request.inReportMode,
    targetReportId,
    isLoading:
      period.isLoading ||
      queries.byPeriodQ.isLoading ||
      (request.isOwnDeck && queries.crossAuthorsQ.isLoading) ||
      foreignContentPending,
    isError: period.isError || (queries.byPeriodQ.isError && queries.byPeriodQ.data === undefined),
    stale,
    slides,
    section: queries.byPeriodQ.data?.editableSection ?? null,
    formData,
    canInlineEdit: canEditInlineRecord({
      targetReportId,
      isOwnDeck: request.isOwnDeck,
      formData,
    }),
    refetchSection,
    isRetrying: period.isFetching || queries.byPeriodQ.isFetching,
    retry,
    recordOmissions: queries.byPeriodQ.data?.recordOmissions,
  };
}
