"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import type { MyHistoryEntry, ReportSectionReadModel } from "@weeklyreport/shared";
import { usePathname, useSearchParams } from "next/navigation";
import { useContext, useMemo } from "react";

import { useAppLocale } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { getScalarSearchParam } from "../../../../shared/lib/navigation/scalar-search-param";
import type {
  TRPCProcedureOutput,
  TRPCProxy,
  TRPCQueryResult,
} from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { LEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import { leadSlidePreview, withSlideSections } from "../../../report-sections";
import {
  buildLeadSlidePeriodOptions,
  resolveLeadSlideReportId,
} from "../../model/lead-slide-periods";
import { buildLeadDeckModel, type LeadDeckModelContext } from "../../model/lead-slides-deck-model";
import type { SectionSlideModel } from "../../model/section-slide-contracts";

type LeadSlideByPeriodProcedure = TRPCProxy["leadForm"]["byPeriod"];
type LeadSlideByPeriodData = Omit<TRPCProcedureOutput<LeadSlideByPeriodProcedure>, "section"> & {
  readonly section: ReportSectionReadModel;
  readonly editableSection: ReportSectionReadModel;
};
type LeadSlideByPeriodQuery = UseQueryResult<
  LeadSlideByPeriodData,
  TRPCQueryResult<LeadSlideByPeriodProcedure>["error"]
>;
type LeadSlideCrossAuthorsProcedure = TRPCProxy["leadForm"]["crossAuthors"];
type LeadSlideCrossAuthorsQuery = UseQueryResult<
  TRPCProcedureOutput<LeadSlideCrossAuthorsProcedure>,
  TRPCQueryResult<LeadSlideCrossAuthorsProcedure>["error"]
>;

interface LeadSlideSectionQueries {
  readonly byPeriodQ: LeadSlideByPeriodQuery;
  readonly crossAuthorsQ: LeadSlideCrossAuthorsQuery;
}

function isOwnLeadDeck(authorId: string | undefined, currentUserId: string | null): boolean {
  if (authorId === undefined) return true;
  return currentUserId !== null && authorId === currentUserId;
}

export interface LeadDeckRequest {
  readonly inReportMode: boolean;
  readonly requestedReportId: string | null;
  readonly authorId: string | undefined;
  readonly currentUserId: string | null;
  readonly isOwnDeck: boolean;
  readonly isEveryone: boolean;
}

// Route, query string and session together decide whose deck is on screen and
// whether cross-author rows may be shown at all.
export function useLeadDeckRequest(
  initialReportId: string | null,
  visibilityMode: "mine" | "everyone",
): LeadDeckRequest {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const session = useContext(SessionContext);

  const inReportMode = pathname.startsWith(`${LEAD_REPORT_ROUTE}/`);
  const authorId = getScalarSearchParam(searchParams, "authorId") ?? undefined;
  const currentUserId = session?.user?.id ?? null;
  const isOwnDeck = isOwnLeadDeck(authorId, currentUserId);

  return {
    inReportMode,
    requestedReportId: inReportMode
      ? initialReportId
      : getScalarSearchParam(searchParams, "reportId"),
    authorId,
    currentUserId,
    isOwnDeck,
    isEveryone: isOwnDeck && visibilityMode === "everyone",
  };
}

interface LeadDeckStaleRead {
  readonly updatedAt: number;
  readonly isFetching: boolean;
}

interface LeadDeckPeriod {
  readonly history: readonly MyHistoryEntry[] | undefined;
  readonly targetReportId: string;
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly isFetching: boolean;
  readonly staleReads: readonly LeadDeckStaleRead[];
  readonly refetch: () => void;
}

function useLeadPeriodReads() {
  const trpc = useTRPC();
  const activeQ = useQuery(trpc.reports.getActive.queryOptions());
  const historyQ = useQuery(trpc.reports.myHistory.queryOptions({ limit: 50 }));
  useQueryErrorHandler(activeQ, {
    event: "leadSlides.getActive.load_failed",
    component: "LeadSlidesClient",
    procedure: "reports.getActive",
  });
  return { activeQ, historyQ };
}

// Preserve an explicit report request; otherwise select the active or newest
// available history option according to the period resolver.
function useTargetReportId(
  history: readonly MyHistoryEntry[] | undefined,
  activeReportId: string | null,
  requestedReportId: string | null,
): string {
  const locale = useAppLocale();
  const periodOptions = useMemo(
    () => buildLeadSlidePeriodOptions(history ?? [], activeReportId, locale),
    [history, activeReportId, locale],
  );
  return useMemo(
    () =>
      resolveLeadSlideReportId({
        options: periodOptions,
        requestedReportId,
        activeReportId,
      }),
    [periodOptions, requestedReportId, activeReportId],
  );
}

export function useLeadDeckPeriod(requestedReportId: string | null): LeadDeckPeriod {
  const { activeQ, historyQ } = useLeadPeriodReads();
  const activeReportId = activeQ.data?.reportId ?? null;
  const history = historyQ.data?.items;
  const targetReportId = useTargetReportId(history, activeReportId, requestedReportId);
  const failedReads = [activeQ, historyQ].filter((query) => query.isError);
  const staleReads = failedReads
    .filter((query) => query.data !== undefined)
    .map((query) => ({ updatedAt: query.dataUpdatedAt, isFetching: query.isFetching }));

  return {
    history,
    targetReportId,
    isLoading: activeQ.isLoading || historyQ.isLoading,
    isError: failedReads.some((query) => query.data === undefined),
    isFetching: activeQ.isFetching || historyQ.isFetching,
    staleReads,
    refetch: () => {
      if (activeQ.isError) void activeQ.refetch();
      if (historyQ.isError) void historyQ.refetch();
    },
  };
}

// The slide reads for the target report. The cross-author status read is
// privileged, so it carries its own enablement gate.
export function useLeadSlideSectionQueries(
  { authorId, isOwnDeck }: LeadDeckRequest,
  targetReportId: string,
): LeadSlideSectionQueries {
  const trpc = useTRPC();

  const byPeriodQ = useQuery({
    ...trpc.leadForm.byPeriod.queryOptions({
      reportId: targetReportId,
      authorId,
    }),
    // Slides show finished records only; an inline save still needs the rest.
    select: withSlideSections,
    enabled: targetReportId !== "",
  });
  const crossAuthorsQ = useQuery({
    ...trpc.leadForm.crossAuthors.queryOptions({ reportId: targetReportId }),
    enabled: targetReportId !== "" && isOwnDeck,
  });

  useQueryErrorHandler(byPeriodQ, {
    event: "leadSlides.byPeriod.load_failed",
    component: "LeadSlidesClient",
    procedure: "leadForm.byPeriod",
    context: { reportId: targetReportId || null },
  });

  return { byPeriodQ, crossAuthorsQ };
}

interface LeadDeckSourceData {
  readonly currentUserId: string | null;
  readonly byPeriodData: { section?: ReportSectionReadModel | null } | undefined;
  readonly crossAuthors: LeadDeckModelContext["foreignHealth"] | undefined;
  readonly foreignContent: Parameters<typeof buildLeadDeckModel>[1] | undefined;
  readonly isOwnDeck: boolean;
  readonly isEveryone: boolean;
  readonly visibilityHydrated: boolean;
}

function useVisibleForeignRows({
  foreignContent,
  isOwnDeck,
  isEveryone,
  visibilityHydrated,
}: LeadDeckSourceData) {
  return useMemo(
    () => (isOwnDeck && isEveryone && visibilityHydrated ? (foreignContent ?? []) : []),
    [foreignContent, isEveryone, isOwnDeck, visibilityHydrated],
  );
}

// The slide read models the deck renders. Foreign rows only ever reach the
// model while "everyone" is on AND hydrated.
export function useLeadDeckSlides(source: LeadDeckSourceData): SectionSlideModel[] {
  const { byPeriodData, crossAuthors, isOwnDeck, currentUserId } = source;
  const locale = useAppLocale();
  const foreignContentRows = useVisibleForeignRows(source);
  const sectionModel = useMemo(() => {
    if (!byPeriodData?.section) return null;
    const section = leadSlidePreview(byPeriodData.section, isOwnDeck ? currentUserId : null);
    return buildLeadDeckModel(section, foreignContentRows, {
      foreignHealth: isOwnDeck ? (crossAuthors ?? []) : [],
      locale,
    });
  }, [byPeriodData, crossAuthors, foreignContentRows, isOwnDeck, currentUserId, locale]);
  return useMemo(() => (sectionModel ? [sectionModel] : []), [sectionModel]);
}
