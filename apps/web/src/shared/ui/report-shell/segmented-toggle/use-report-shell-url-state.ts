"use client";

import { useCallback, useState } from "react";

import { getScalarSearchParam } from "../../../lib/navigation/scalar-search-param";
import { type UpdateQuery, useReportQueryNavigation } from "./use-report-query-navigation";

export type ReportShellScopeValue = "product" | "lead";

export interface SlideAddress {
  readonly source?: string;
  readonly index: number;
  readonly select: (index: number) => void;
}

export interface ReportShellUrlState {
  readonly slide?: SlideAddress | undefined;
  // null/"" deletes a key. stripParams members are always deleted first so
  // one-shot markers never survive an in-shell navigation.
  readonly buildQuery: (overrides: Record<string, string | null>) => string;
  readonly includeArchive: boolean;
  readonly setIncludeArchive: (value: boolean) => void;
  readonly scope: ReportShellScopeValue;
  readonly setScope: (value: ReportShellScopeValue) => void;
  readonly reviewIntent: boolean;
  readonly setReviewIntent: (value: boolean) => void;
  readonly navigateAuthor: (authorId: string) => void;
}

function useReportShellSetters(updateQuery: UpdateQuery) {
  const setIncludeArchive = useCallback(
    (value: boolean) => {
      updateQuery({ archive: value ? "1" : null });
    },
    [updateQuery],
  );
  const setScope = useCallback(
    (value: ReportShellScopeValue) => {
      updateQuery({ scope: value === "lead" ? "lead" : null, slide: null });
    },
    [updateQuery],
  );
  const setReviewIntent = useCallback(
    (value: boolean) => {
      updateQuery({ review: value ? "1" : null }, "push");
    },
    [updateQuery],
  );
  const navigateAuthor = useCallback(
    (authorId: string) => {
      updateQuery({ scope: "lead", authorId, slide: null });
    },
    [updateQuery],
  );
  return { setIncludeArchive, setScope, setReviewIntent, navigateAuthor };
}

function useSlideAddress({
  controlParams,
  buildQuery,
}: ReturnType<typeof useReportQueryNavigation>) {
  const source = controlParams.toString();
  const [local, setLocal] = useState<{ source: string; index: number } | null>(null);
  if (local && local.source !== source) setLocal(null);
  const number = Number(getScalarSearchParam(controlParams, "slide"));
  const fromLink = Number.isInteger(number) && number > 0 ? number - 1 : 0;
  const slide: SlideAddress = {
    source: buildQuery({ slide: null }),
    index: local?.index ?? fromLink,
    select: (index) => {
      const query = buildQuery({ slide: String(index + 1) });
      window.history.replaceState(null, "", query + window.location.hash);
      setLocal({ source, index });
    },
  };
  return {
    slide,
    buildQuery: (overrides: Record<string, string | null>) =>
      buildQuery(local ? { slide: String(local.index + 1), ...overrides } : overrides),
  };
}

// One pending URL owner keeps overlapping controls and destination links aligned.
export function useReportShellUrlState({
  stripParams,
}: {
  readonly stripParams: readonly string[];
}): ReportShellUrlState {
  const navigation = useReportQueryNavigation(stripParams);
  const { updateQuery, controlParams } = navigation;
  const { slide, buildQuery } = useSlideAddress(navigation);
  const includeArchive = getScalarSearchParam(controlParams, "archive") === "1";
  const scope: ReportShellScopeValue =
    getScalarSearchParam(controlParams, "scope") === "lead" ? "lead" : "product";
  const reviewIntent = getScalarSearchParam(controlParams, "review") === "1";
  const setters = useReportShellSetters(updateQuery);
  return { buildQuery, includeArchive, scope, reviewIntent, slide, ...setters };
}
