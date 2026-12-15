"use client";

import { useQuery } from "@tanstack/react-query";
import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { usePathname, useSearchParams } from "next/navigation";
import { useContext, useMemo } from "react";

import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { getScalarSearchParam } from "../../../../shared/lib/navigation/scalar-search-param";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { LEAD_REPORT_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import { withSlideSections } from "../../../report-sections";
import {
  buildLeadSlidePeriodOptions,
  resolveLeadSlideReportId,
} from "../../model/lead-slide-periods";
import { buildLeadDeckModel } from "../../model/lead-slides-deck-model";
import type { SectionSlideModel } from "../../model/section-slide-contracts";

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

// Preserve an explicit report request; otherwise select the active or newest
// available history option according to the period resolver.
export function useLeadDeckPeriod(requestedReportId: string | null): {
  history:
    | readonly Readonly<{
        sectionId: string;
        reportId: string;
        periodStart: Date;
        periodEnd: Date;
        reportStatus: "draft" | "published";
        sectionStatus: "draft" | "submitted";
        submittedAt: Date | null;
        publishedAt: Date | null;
        publishedOmissions?:
          Readonly<{ risks: number; decisions: number; unknown: boolean }> | undefined;
        retainedDrafts?:
          | Readonly<{
              risks: number;
              decisions: number;
              readOnlyReason: "archived" | "reopened" | "published" | "not-current";
            }>
          | undefined;
        trafficLights?: Readonly<{ green: number; yellow: number; red: number }> | undefined;
        itemCount?: number | undefined;
        riskCount?: number | undefined;
        decisionCount?: number | undefined;
        priorityCount?: number | undefined;
        productCount?: number | undefined;
        archived?: boolean | undefined;
        reopened?: boolean | undefined;
        createdAt?: Date | undefined;
        updatedAt?: Date | undefined;
        lastEditAt?: Date | null | undefined;
      }>[]
    | undefined;
  targetReportId: string;
  isLoading: boolean;
  isError: boolean;
} {
  const trpc = useTRPC();
  const activeQ = useQuery(trpc.reports.getActive.queryOptions());
  const historyQ = useQuery(trpc.reports.myHistory.queryOptions({ limit: 50 }));
  useQueryErrorHandler(activeQ, {
    event: "leadSlides.getActive.load_failed",
    component: "LeadSlidesClient",
    procedure: "reports.getActive",
  });

  const activeReportId = activeQ.data?.reportId ?? null;
  const periodOptions = useMemo(
    () => buildLeadSlidePeriodOptions(historyQ.data?.items ?? [], activeReportId),
    [historyQ.data?.items, activeReportId],
  );
  const targetReportId = useMemo(
    () =>
      resolveLeadSlideReportId({
        options: periodOptions,
        requestedReportId,
        activeReportId,
      }),
    [periodOptions, requestedReportId, activeReportId],
  );

  return {
    history: historyQ.data?.items,
    targetReportId,
    isLoading: activeQ.isLoading || historyQ.isLoading,
    isError: activeQ.isError || historyQ.isError,
  };
}

// The slide reads for the target report. The cross-author status read is
// privileged, so it carries its own enablement gate.
function useLeadSlideSectionQueriesImpl(
  { authorId, isOwnDeck }: LeadDeckRequest,
  targetReportId: string,
) {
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
export function useLeadSlideSectionQueries(
  ...args: Parameters<typeof useLeadSlideSectionQueriesImpl>
): ReturnType<typeof useLeadSlideSectionQueriesImpl> {
  return useLeadSlideSectionQueriesImpl(...args);
}

interface LeadDeckSourceData {
  readonly byPeriodData: { section?: ReportSectionReadModel | null } | undefined;
  readonly crossAuthors: Parameters<typeof buildLeadDeckModel>[1] | undefined;
  readonly foreignContent: Parameters<typeof buildLeadDeckModel>[2] | undefined;
  readonly isOwnDeck: boolean;
  readonly isEveryone: boolean;
  readonly visibilityHydrated: boolean;
}

// The slide read models the deck renders. Foreign rows only ever reach the
// model while "everyone" is on AND hydrated.
export function useLeadDeckSlides({
  byPeriodData,
  crossAuthors,
  foreignContent,
  isOwnDeck,
  isEveryone,
  visibilityHydrated,
}: LeadDeckSourceData): SectionSlideModel[] {
  const foreignContentRows = useMemo(
    () => (isOwnDeck && isEveryone && visibilityHydrated ? (foreignContent ?? []) : []),
    [foreignContent, isEveryone, isOwnDeck, visibilityHydrated],
  );
  const sectionModel = useMemo(() => {
    if (!byPeriodData?.section) return null;
    return buildLeadDeckModel(
      byPeriodData.section,
      isOwnDeck ? (crossAuthors ?? []) : [],
      foreignContentRows,
      isEveryone && visibilityHydrated,
    );
  }, [byPeriodData, crossAuthors, foreignContentRows, isEveryone, isOwnDeck, visibilityHydrated]);
  return useMemo(() => (sectionModel ? [sectionModel] : []), [sectionModel]);
}
