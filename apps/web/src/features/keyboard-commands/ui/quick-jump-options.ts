"use client";

import { useQueryClient } from "@tanstack/react-query";
import type { CompiledHistoryEntry, MyHistoryEntry, Role } from "@weeklyreport/shared";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { formatPeriodRange, formatWeekLabel } from "../../../shared/lib/format/format-date";
import { webEnv } from "../../../shared/lib/runtime/web-env";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { NAV_LINKS } from "../../../shared/ui/navigation/nav-links/nav-links";
import {
  extractReportId,
  leadHref,
  productHref,
  type QuickJumpOption,
  reportHref,
  uniqueById,
} from "../model/quick-jump-model";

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

function myHistoryItems(data: unknown): readonly MyHistoryEntry[] {
  if (data === undefined || data === null || typeof data !== "object") return [];
  const record = data as { readonly items?: unknown; readonly pages?: unknown };
  if (Array.isArray(record.items)) return record.items as readonly MyHistoryEntry[];
  if (Array.isArray(record.pages)) {
    const pages = record.pages as readonly { readonly items?: readonly MyHistoryEntry[] }[];
    return pages.flatMap((page) => page.items ?? []);
  }
  return [];
}

function compiledEntries(data: unknown): readonly CompiledHistoryEntry[] {
  if (data === undefined || data === null || typeof data !== "object") return [];
  const record = data as { readonly entries?: unknown };
  return Array.isArray(record.entries) ? (record.entries as readonly CompiledHistoryEntry[]) : [];
}

function activeReportId(data: unknown): string | null {
  if (data === undefined || data === null || typeof data !== "object") return null;
  const record = data as { readonly reportId?: unknown };
  return typeof record.reportId === "string" ? record.reportId : null;
}

interface ReportSectionLike {
  readonly reportId?: string;
  readonly authorId: string;
  readonly authorName: string;
  readonly projects: readonly { readonly projectId: string; readonly projectName: string }[];
}

function overviewSection(data: unknown): ReportSectionLike | null {
  if (data === undefined || data === null || typeof data !== "object") return null;
  const record = data as {
    readonly current?: { readonly section?: ReportSectionLike };
  };
  return record.current?.section ?? null;
}

function formSection(data: unknown): ReportSectionLike | null {
  if (data === undefined || data === null || typeof data !== "object") return null;
  const record = data as { readonly section?: ReportSectionLike };
  return record.section ?? null;
}

interface WeeklyReportCacheShape {
  readonly status: string;
  readonly reportId: string;
  readonly portfolioOverview: readonly {
    readonly productId: string;
    readonly productName: string;
  }[];
  readonly leadSections: readonly ReportSectionLike[];
}

function weeklyReport(data: unknown): WeeklyReportCacheShape | null {
  if (data === undefined || data === null || typeof data !== "object") return null;
  const record = data as Partial<WeeklyReportCacheShape>;
  return record.status === "active" && typeof record.reportId === "string"
    ? (record as WeeklyReportCacheShape)
    : null;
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
  const sections = uniqueById(
    [...overviewSections, ...formSections]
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
  const reportId = extractReportId(pathname);
  const reportOptions =
    reportId === null ? [] : reportOptionsFromCache({ role, reportId, queryClient, trpc });
  return [...pages, ...weeks, ...reportOptions];
}

// Reads only cache entries of queries the screen already made. Every lookup
// below is a cache read; no new request is ever started from the palette.
export function useQuickJumpOptions(role: Role): readonly QuickJumpOption[] {
  useQueryCacheVersion();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const pathname = usePathname();
  const locale = useAppLocale();
  const t = useTranslations("keyboard");
  const tNav = useTranslations("nav");
  return buildQuickJumpOptions({ role, queryClient, trpc, pathname, locale, t, tNav });
}
