"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect } from "react";

import {
  readRetainedDraftCopy,
  writeRetainedDraftCopy,
} from "../../../../../../shared/lib/navigation/retained-draft-copy";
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

export function useLeadFormRedirects({
  pinnedReportId,
  redirectToCanonical,
  isSlidesMode,
  canonicalMode,
  activeReportId,
  shouldRouteHeadLikeAwayFromLeadForm,
}: UseLeadFormRedirectsInput): void {
  const router = useRouter();
  const searchParams = useSearchParams();

  const feedbackQuery = useCallback(() => {
    const next = new URLSearchParams();
    for (const key of [
      "feedback",
      "feedbackUrl",
      "agentationSession",
      "agentationAnnotation",
    ] as const) {
      const value = getScalarSearchParam(searchParams, key);
      if (value) next.set(key, value);
    }
    return next;
  }, [searchParams]);

  // Resolve the unpinned entry route once the active reportId is known; skip
  // if already pinned or no active period is available yet.
  useEffect(() => {
    if (!redirectToCanonical) return;
    if (pinnedReportId) return;
    if (shouldRouteHeadLikeAwayFromLeadForm) return;
    if (!activeReportId) return;
    const next = feedbackQuery();
    writeRetainedDraftCopy(next, readRetainedDraftCopy(searchParams));
    const authorId = getScalarSearchParam(searchParams, "authorId");
    if (authorId) next.set("authorId", authorId);
    if (canonicalMode) next.set("mode", canonicalMode);
    else if (isSlidesMode) next.set("mode", "slides");
    const query = next.toString();
    const suffix = query ? `?${query}` : "";
    router.replace(`/reporter/report/${activeReportId}${suffix}`);
  }, [
    redirectToCanonical,
    pinnedReportId,
    activeReportId,
    isSlidesMode,
    canonicalMode,
    searchParams,
    shouldRouteHeadLikeAwayFromLeadForm,
    router,
    feedbackQuery,
  ]);

  useEffect(() => {
    if (!shouldRouteHeadLikeAwayFromLeadForm) return;
    const next = feedbackQuery();
    const authorId = getScalarSearchParam(searchParams, "authorId");
    if (authorId) next.set("authorId", authorId);
    const query = next.toString();
    const querySuffix = query ? `?${query}` : "";
    const destination = headReportDestination({ pinnedReportId, query, querySuffix });
    router.replace(destination);
  }, [feedbackQuery, pinnedReportId, router, searchParams, shouldRouteHeadLikeAwayFromLeadForm]);
}
