"use client";

import { DEFAULT_ORGANIZATION_IDENTITY } from "@weeklyreport/shared";
import { useRouter, useSearchParams } from "next/navigation";
import { useContext, useEffect, useMemo } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useDocumentTitle } from "../../../../shared/hooks/browser/use-document-title";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import {
  formatPeriodRangeWithYear,
  isoWeekNumber,
} from "../../../../shared/lib/format/format-date";
import { getScalarSearchParam } from "../../../../shared/lib/navigation/scalar-search-param";

interface CanonicalRedirectArgs {
  readonly enabled: boolean | undefined;
  readonly reportId: string | undefined;
  readonly resolvedReportId: string | null;
  readonly focusedAuthorId: string | null;
  readonly canonicalBasePath: string;
}

// `resolvedReportId` already decides whether the active report answer is fresh
// enough for this navigation (a client fetch after mount or server hydration).

const CARRIED_PARAMS = [
  "mode",
  "scope",
  "archive",
  "feedback",
  "feedbackUrl",
  "agentationSession",
  "agentationAnnotation",
] as const;

function canonicalQuerySuffix(
  searchParams: Parameters<typeof getScalarSearchParam>[0],
  focusedAuthorId: string | null,
): string {
  const next = new URLSearchParams();
  if (focusedAuthorId) next.set("authorId", focusedAuthorId);
  for (const key of CARRIED_PARAMS) {
    const value = getScalarSearchParam(searchParams, key);
    if (value) next.set(key, value);
  }
  const query = next.toString();
  return query ? `?${query}` : "";
}

// The unpinned entry route resolves to the active report URL once known.
export function useCanonicalReportRedirect({
  enabled,
  reportId,
  resolvedReportId,
  focusedAuthorId,
  canonicalBasePath,
}: CanonicalRedirectArgs): void {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (!enabled || reportId || !resolvedReportId) return;
    const querySuffix = canonicalQuerySuffix(searchParams, focusedAuthorId);
    router.replace(`${canonicalBasePath}/${resolvedReportId}${querySuffix}`, {
      scroll: false,
    });
  }, [
    enabled,
    reportId,
    resolvedReportId,
    focusedAuthorId,
    router,
    canonicalBasePath,
    searchParams,
  ]);
}

interface ReportPeriodBounds {
  readonly periodStart: unknown;
  readonly periodEnd: unknown;
}

// The page the reader is on, named as the menu and the route titles name it. The
// surface that shows the report knows it and passes it in.
export type ReportTitlePage = "latest" | "report" | "headReport";

// Period bounds arrive untyped-at-runtime from the transport, so the title is
// only written once both ends really are Dates.
export function useReportDocumentTitle(
  period: ReportPeriodBounds | undefined,
  page: ReportTitlePage = "report",
): void {
  const locale = useAppLocale();
  const t = useTranslations("headReports");
  const pageName = useTranslations("nav")(`pages.${page}`);
  const titleParts = useMemo(() => {
    const start = period?.periodStart;
    const end = period?.periodEnd;
    if (!(start instanceof Date) || !(end instanceof Date)) return null;
    return {
      week: isoWeekNumber(start),
      range: formatPeriodRangeWithYear(start, end, locale),
    };
  }, [period, locale]);
  // Mirrors the root metadata template (`%s · ${orgName}`); absent organization
  // resolves to the canonical tenant-neutral placeholder, never a product brand.
  const titleBrand =
    useContext(SessionContext)?.organization?.fullName ?? DEFAULT_ORGANIZATION_IDENTITY.fullName;

  useDocumentTitle(
    titleParts && t("shell.documentTitle", { ...titleParts, page: pageName, brand: titleBrand }),
  );
}
