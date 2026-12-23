"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { Role } from "@weeklyreport/shared";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { formatPeriodRange, formatWeekLabel } from "../../../shared/lib/format/format-date";
import { webEnv } from "../../../shared/lib/runtime/web-env";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { NAV_LINKS } from "../../../shared/ui/navigation/nav-links/nav-links";
import {
  activeReportId,
  activeSection,
  compiledEntries,
  formSection,
  myHistoryItems,
  overviewSection,
  type ReportSectionLike,
  weeklyReport,
} from "../model/quick-jump-cache";
import {
  extractReportId,
  leadHref,
  productHref,
  type QuickJumpOption,
  reportHref,
  uniqueById,
} from "../model/quick-jump-model";
import { type QuickJumpReadState, useQuickJumpReads } from "./quick-jump-reads";

function useQueryCacheVersion(): void {
  const queryClient = useQueryClient();
  const [, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const unsubscribe = queryClient.getQueryCache().subscribe(() => {
      // Cache writes can happen while another screen renders; defer the
      // subscription update so the palette never updates during that render.
      queueMicrotask(() => {
        if (!controller.signal.aborted) setVersion((current) => current + 1);
      });
    });
    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [queryClient]);
}

function pageOptions(role: Role, tNav: AppTranslator<"nav">) {
  return NAV_LINKS.filter(
    (link) =>
      link.roles.includes(role) && (link.feature !== "productFeedback" || webEnv.productFeedback()),
  ).map((link) => ({
    id: `page:${link.href}`,
    group: "pages" as const,
    label: tNav(link.labelKey),
    href: link.href,
  }));
}

function weekOption({
  role,
  entry,
  currentReportId,
  locale,
  currentLabel,
}: {
  readonly role: Role;
  readonly entry: {
    readonly reportId: string;
    readonly periodStart: Date;
    readonly periodEnd: Date;
  };
  readonly currentReportId: string | null;
  readonly locale: ReturnType<typeof useAppLocale>;
  readonly currentLabel: string;
}): QuickJumpOption {
  const period = formatPeriodRange(entry.periodStart, entry.periodEnd, locale);
  return {
    id: `week:${entry.reportId}`,
    group: "weeks",
    label: formatWeekLabel(entry.periodStart, locale),
    detail: entry.reportId === currentReportId ? `${period} · ${currentLabel}` : period,
    href: reportHref(role, entry.reportId),
  };
}

function reportContentOptions({
  role,
  reportId,
  sections,
  products,
}: {
  readonly role: Role;
  readonly reportId: string;
  readonly sections: readonly ReportSectionLike[];
  readonly products: readonly { readonly productId: string; readonly productName: string }[];
}): readonly QuickJumpOption[] {
  const sectionProducts = sections.flatMap((section) =>
    section.projects.map((project) => ({
      id: project.projectId,
      productId: project.projectId,
      productName: project.projectName,
    })),
  );
  const allProducts = uniqueById([
    ...products.map((product) => ({
      id: product.productId,
      productId: product.productId,
      productName: product.productName,
    })),
    ...sectionProducts,
  ]);
  // A lead's report holds only their own section, so there is no one to jump to.
  const leads =
    role === "lead"
      ? []
      : uniqueById(sections.map((section) => ({ ...section, id: section.authorId })));
  return [
    ...allProducts.map((product) => ({
      id: `product:${product.productId}`,
      group: "products" as const,
      label: product.productName,
      href: productHref(role, reportId, product.productId),
    })),
    ...leads.map((lead) => ({
      id: `lead:${lead.authorId}`,
      group: "leads" as const,
      label: lead.authorName,
      href: leadHref(role, reportId, lead.authorId),
    })),
  ];
}

function reportOptionsFromCache({
  role,
  reportId,
  queryClient,
  trpc,
}: {
  readonly role: Role;
  readonly reportId: string;
  readonly queryClient: ReturnType<typeof useQueryClient>;
  readonly trpc: ReturnType<typeof useTRPC>;
}): readonly QuickJumpOption[] {
  if (role !== "lead") {
    const latest = queryClient
      .getQueriesData({ queryKey: trpc.weeklyReport.get.pathFilter().queryKey })
      .map(([, data]) => weeklyReport(data))
      .find((report) => report?.reportId === reportId);
    if (!latest) return [];
    return reportContentOptions({
      role,
      reportId,
      sections: latest.leadSections,
      products: latest.portfolioOverview,
    });
  }
  const overviewSections = queryClient
    .getQueriesData({ queryKey: trpc.leadForm.statusOverview.pathFilter().queryKey })
    .flatMap(([, data]) => {
      const section = overviewSection(data);
      return section ? [section] : [];
    });
  const formSections = queryClient
    .getQueriesData({ queryKey: trpc.leadForm.byPeriod.pathFilter().queryKey })
    .flatMap(([, data]) => {
      const section = formSection(data);
      return section ? [section] : [];
    });
  const activeSections = queryClient
    .getQueriesData({ queryKey: trpc.reports.getActive.pathFilter().queryKey })
    .flatMap(([, data]) => {
      const section = activeSection(data);
      return section ? [section] : [];
    });
  const sections = uniqueById(
    [...overviewSections, ...formSections, ...activeSections]
      .filter((section) => section.reportId === undefined || section.reportId === reportId)
      .map((section) => ({ ...section, id: `${section.authorId}:${section.reportId ?? ""}` })),
  );
  return reportContentOptions({ role, reportId, sections, products: [] });
}

function buildQuickJumpOptions({
  role,
  queryClient,
  trpc,
  pathname,
  locale,
  t,
  tNav,
}: {
  readonly role: Role;
  readonly queryClient: ReturnType<typeof useQueryClient>;
  readonly trpc: ReturnType<typeof useTRPC>;
  readonly pathname: string;
  readonly locale: ReturnType<typeof useAppLocale>;
  readonly t: AppTranslator<"keyboard">;
  readonly tNav: AppTranslator<"nav">;
}): readonly QuickJumpOption[] {
  const pages = pageOptions(role, tNav);
  const currentReportId =
    queryClient
      .getQueriesData({ queryKey: trpc.reports.getActive.pathFilter().queryKey })
      .map(([, data]) => activeReportId(data))
      .find((id) => id !== null) ?? null;
  const currentLabel = t("quickJump.current");
  const weeks =
    role === "lead"
      ? uniqueById(
          queryClient
            .getQueriesData({ queryKey: trpc.reports.myHistory.pathFilter().queryKey })
            .flatMap(([, data]) => myHistoryItems(data))
            .map((entry) => ({ ...entry, id: entry.reportId })),
        ).map((entry) => weekOption({ role, entry, currentReportId, locale, currentLabel }))
      : uniqueById(
          queryClient
            .getQueriesData({ queryKey: trpc.reports.compiledHistory.pathFilter().queryKey })
            .flatMap(([, data]) => compiledEntries(data))
            .map((entry) => ({ ...entry, id: entry.reportId })),
        ).map((entry) => weekOption({ role, entry, currentReportId, locale, currentLabel }));
  const reportId = shownReportId({ role, pathname, queryClient, trpc });
  const reportOptions =
    reportId === null ? [] : reportOptionsFromCache({ role, reportId, queryClient, trpc });
  return [...pages, ...weeks, ...reportOptions];
}

// The report on screen, else the current one of the role.
function shownReportId({
  role,
  pathname,
  queryClient,
  trpc,
}: {
  readonly role: Role;
  readonly pathname: string;
  readonly queryClient: ReturnType<typeof useQueryClient>;
  readonly trpc: ReturnType<typeof useTRPC>;
}): string | null {
  const fromPath = extractReportId(pathname);
  if (fromPath !== null) return fromPath;
  if (role === "lead") {
    return activeReportId(queryClient.getQueryData(trpc.reports.getActive.queryKey()));
  }
  return (
    weeklyReport(queryClient.getQueryData(trpc.weeklyReport.get.queryKey({})))?.reportId ?? null
  );
}

// Options come from the cache; what the screen has not read is read on opening.
export function useQuickJumpOptions(role: Role): {
  readonly options: readonly QuickJumpOption[];
  readonly reads: QuickJumpReadState;
} {
  useQueryCacheVersion();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const locale = useAppLocale();
  const t = useTranslations("keyboard");
  const tNav = useTranslations("nav");
  const options = buildQuickJumpOptions({ role, queryClient, trpc, pathname, locale, t, tNav });
  const reads = useQuickJumpReads({
    role,
    reportId: extractReportId(pathname),
    missingWeeks: !options.some((option) => option.group === "weeks"),
    missingReport: !options.some((option) => option.group === "products"),
  });
  return { options, reads };
}
