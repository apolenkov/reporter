"use client";

import { type ReadonlyURLSearchParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";

import {
  canonicalLeadReportPath,
  feedbackSearchParams,
} from "../../../../../../shared/lib/navigation/canonical-lead-report-path";
import { getScalarSearchParam } from "../../../../../../shared/lib/navigation/scalar-search-param";

interface UseLeadFormRedirectsInput {
  readonly pinnedReportId: string | undefined;
  readonly redirectToCanonical: boolean | undefined;
  readonly isSlidesMode: boolean;
  readonly canonicalMode?: "overview" | "edit" | "slides" | undefined;
  readonly activeReportId: string | null;
  readonly shouldRouteHeadLikeAwayFromLeadForm: boolean;
}

function headReportDestination({
  pinnedReportId,
  query,
  querySuffix,
}: {
  readonly pinnedReportId: string | undefined;
  readonly query: string;
  readonly querySuffix: string;
}): string {
  if (pinnedReportId) return `/head/report/${encodeURIComponent(pinnedReportId)}${querySuffix}`;
  if (query) return `/head/report?${query}`;
  return "/head/dashboard";
}

type RedirectNavigation = UseLeadFormRedirectsInput & {
  readonly router: { readonly replace: (href: string) => void };
  readonly searchParams: ReadonlyURLSearchParams;
};

// Resolve the unpinned entry route once the active reportId is known; skip
// if already pinned or no active period is available yet.
function useCanonicalEntryRedirect({
  pinnedReportId,
  redirectToCanonical,
  isSlidesMode,
  canonicalMode,
  activeReportId,
  shouldRouteHeadLikeAwayFromLeadForm,
  router,
  searchParams,
}: RedirectNavigation): void {
  useEffect(() => {
    if (!redirectToCanonical) return;
    if (pinnedReportId) return;
    if (shouldRouteHeadLikeAwayFromLeadForm) return;
    if (!activeReportId) return;
    const mode = canonicalMode ?? (isSlidesMode ? "slides" : undefined);
    router.replace(canonicalLeadReportPath(activeReportId, searchParams, mode));
  }, [
    redirectToCanonical,
    pinnedReportId,
    activeReportId,
    isSlidesMode,
    canonicalMode,
    searchParams,
    shouldRouteHeadLikeAwayFromLeadForm,
    router,
  ]);
}

function useHeadLikeRedirect({
  pinnedReportId,
  shouldRouteHeadLikeAwayFromLeadForm,
  router,
  searchParams,
}: RedirectNavigation): void {
  useEffect(() => {
    if (!shouldRouteHeadLikeAwayFromLeadForm) return;
    const next = feedbackSearchParams(searchParams);
    const authorId = getScalarSearchParam(searchParams, "authorId");
    if (authorId) next.set("authorId", authorId);
    const query = next.toString();
    const querySuffix = query ? `?${query}` : "";
    const destination = headReportDestination({ pinnedReportId, query, querySuffix });
    router.replace(destination);
  }, [pinnedReportId, router, searchParams, shouldRouteHeadLikeAwayFromLeadForm]);
}

export function useLeadFormRedirects(input: UseLeadFormRedirectsInput): void {
  const router = useRouter();
  const searchParams = useSearchParams();
  const navigation = { ...input, router, searchParams };
  useCanonicalEntryRedirect(navigation);
  useHeadLikeRedirect(navigation);
}
