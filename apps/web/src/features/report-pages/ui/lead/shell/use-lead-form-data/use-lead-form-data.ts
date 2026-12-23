"use client";

import { useSearchParams } from "next/navigation";
import { useContext } from "react";

import { isHeadLike } from "../../../../../../shared/lib/auth/role-predicates";
import type { SessionUser } from "../../../../../../shared/lib/auth/session-provider";
import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import { getScalarSearchParam } from "../../../../../../shared/lib/navigation/scalar-search-param";
import type {
  CrossAuthorContentResult,
  DeckVisibilityState,
} from "../presentation/use-lead-form-visibility";
import { useCrossAuthorContent, useDeckVisibility } from "../presentation/use-lead-form-visibility";
import { deriveSessionActors } from "../retained-record-copy-form/use-lead-form-data-helpers";
import { useLeadFormForeignContentPurge } from "./use-lead-form-foreign-content-purge";
import type { LeadFormErrorSources, LeadFormReportsResult } from "./use-lead-form-queries";
import { useLeadFormLoadErrors, useLeadFormReports } from "./use-lead-form-queries";
import { useLeadFormRedirects } from "./use-lead-form-redirects";
import { withSideRead } from "./use-lead-form-required-reads";

interface UseLeadFormDataInput {
  // Path-segment reportId scopes load away from the session's active period.
  readonly reportId?: string | undefined;
  // Entry route → addressed URL once the active reportId is known.
  readonly redirectToCanonical?: boolean | undefined;
  readonly isSlidesMode: boolean;
  readonly canonicalMode?: "overview" | "edit" | "slides" | undefined;
}

// The input restated with the pinned id under its resolved name.
interface LeadFormRoute {
  readonly pinnedReportId: string | undefined;
  readonly redirectToCanonical: boolean | undefined;
  readonly isSlidesMode: boolean;
  readonly canonicalMode?: "overview" | "edit" | "slides" | undefined;
}

// Effects that contribute nothing to the returned view. Registration order is
// load-bearing: purge, then redirects, then load-failure reporting.
function useLeadFormEffects({
  route,
  activeReportId,
  targetReportId,
  currentUserId,
  sessionRole,
  isEveryone,
  visibilityHydrated,
  shouldRouteHeadLikeAwayFromLeadForm,
  errorSources,
}: {
  readonly route: LeadFormRoute;
  readonly activeReportId: string | null;
  readonly targetReportId: string | null;
  readonly currentUserId: string | null;
  readonly sessionRole: SessionUser["role"] | null;
  readonly isEveryone: boolean;
  readonly visibilityHydrated: boolean;
  readonly shouldRouteHeadLikeAwayFromLeadForm: boolean;
  readonly errorSources: LeadFormErrorSources;
}) {
  useLeadFormForeignContentPurge({
    isEveryone,
    visibilityHydrated,
    targetReportId,
    currentUserId,
    sessionRole,
  });

  useLeadFormRedirects({
    pinnedReportId: route.pinnedReportId,
    redirectToCanonical: route.redirectToCanonical,
    isSlidesMode: route.isSlidesMode,
    canonicalMode: route.canonicalMode,
    activeReportId,
    shouldRouteHeadLikeAwayFromLeadForm,
  });

  useLeadFormLoadErrors({
    ...errorSources,
    pinnedReportId: route.pinnedReportId,
    targetReportId,
    sessionRole,
  });
}

export interface LeadFormDataResult extends DeckVisibilityState {
  readonly activeData: LeadFormReportsResult["view"]["activeData"];
  readonly activeReportId: string | null;
  readonly targetReportId: string | null;
  readonly sectionIdForActions: string | null;
  readonly byPeriodData: LeadFormReportsResult["view"]["byPeriodData"];
  readonly readState: LeadFormReportsResult["view"]["readState"];
  readonly refetchSection: LeadFormReportsResult["view"]["refetchSection"];
  readonly historyData: LeadFormReportsResult["view"]["historyData"];
  readonly organizationTimeZone: LeadFormReportsResult["view"]["organizationTimeZone"];
  readonly unifiedView: boolean;
  readonly crossAuthors: LeadFormReportsResult["view"]["crossAuthors"];
  readonly isLoading: boolean;
  readonly foreignContent: CrossAuthorContentResult["data"];
  readonly foreignContentPending: boolean;
  // The co-authors' records never loaded: the form says so beside what it shows.
  readonly foreignContentFailure: CrossAuthorContentResult["read"];
  readonly awaitingRoleRedirect: boolean;
  readonly awaitingCanonicalRedirect: boolean;
}

// Feature-local orchestration for lead-form reads and record visibility.
export function useLeadFormData({
  reportId: pinnedReportId,
  redirectToCanonical,
  isSlidesMode,
  canonicalMode,
}: UseLeadFormDataInput): LeadFormDataResult {
  const route = {
    pinnedReportId,
    redirectToCanonical,
    isSlidesMode,
    canonicalMode,
  };
  const searchParams = useSearchParams();
  const sessionState = useContext(SessionContext);
  const { sessionRole, currentUserId, shouldDeferForSession } = deriveSessionActors(sessionState);
  const shouldRouteHeadLikeAwayFromLeadForm = isHeadLike(sessionRole);

  const { errorSources, view } = useLeadFormReports({
    pinnedReportId,
    sectionFetchEnabled: !shouldRouteHeadLikeAwayFromLeadForm && !shouldDeferForSession,
  });

  const visibility = useDeckVisibility({
    currentUserId,
    targetReportId: view.targetReportId,
    isSlidesMode,
    slidesAuthorId: getScalarSearchParam(searchParams, "authorId"),
  });

  const foreignContent = useCrossAuthorContent({
    currentUserId,
    sessionRole,
    targetReportId: view.targetReportId,
    visibilityHydrated: visibility.visibilityHydrated,
    isEveryone: visibility.isEveryone,
    isForeignSlidesDeck: visibility.isForeignSlidesDeck,
  });

  useLeadFormEffects({
    route,
    activeReportId: view.activeReportId,
    targetReportId: view.targetReportId,
    currentUserId,
    sessionRole,
    isEveryone: visibility.isEveryone,
    visibilityHydrated: visibility.visibilityHydrated,
    shouldRouteHeadLikeAwayFromLeadForm,
    errorSources,
  });

  const { read } = foreignContent;

  return {
    ...view,
    ...visibility,
    readState: withSideRead(view.readState, read),
    foreignContent: foreignContent.data,
    foreignContentPending: foreignContent.isPending,
    foreignContentFailure: read?.isError && read.data === undefined ? read : null,
    awaitingRoleRedirect: shouldRouteHeadLikeAwayFromLeadForm,
    awaitingCanonicalRedirect:
      !!redirectToCanonical && !pinnedReportId && view.activeReportId !== null,
  };
}
