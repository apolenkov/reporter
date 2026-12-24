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
  compiledEntries,
  myHistoryItems,
  weeklyReport,
} from "../model/quick-jump-cache";
import {
  extractReportId,
  type QuickJumpOption,
  reportHref,
  uniqueById,
} from "../model/quick-jump-model";
import { hasNewRecordField } from "./quick-jump-focus";
import { type QuickJumpReadState, useQuickJumpReads } from "./quick-jump-reads";
import { type QuickJumpCache, reportOptionsFromCache } from "./quick-jump-report-options";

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

type OptionsRequest = QuickJumpCache & {
  readonly role: Role;
  readonly pathname: string;
  readonly locale: ReturnType<typeof useAppLocale>;
  readonly t: AppTranslator<"keyboard">;
  readonly tNav: AppTranslator<"nav">;
};

function historyEntries({ role, queryClient, trpc }: OptionsRequest) {
  if (role === "lead") {
    return queryClient
      .getQueriesData({ queryKey: trpc.reports.myHistory.pathFilter().queryKey })
      .flatMap(([, data]) => myHistoryItems(data));
  }
  return queryClient
    .getQueriesData({ queryKey: trpc.reports.compiledHistory.pathFilter().queryKey })
    .flatMap(([, data]) => compiledEntries(data));
}

function weekOptions(request: OptionsRequest): readonly QuickJumpOption[] {
  const { role, queryClient, trpc, locale, t } = request;
  const currentReportId =
    queryClient
      .getQueriesData({ queryKey: trpc.reports.getActive.pathFilter().queryKey })
      .map(([, data]) => activeReportId(data))
      .find((id) => id !== null) ?? null;
  const currentLabel = t("quickJump.current");
  const entries = historyEntries(request).map((entry) => ({ ...entry, id: entry.reportId }));
  return uniqueById(entries).map((entry) =>
    weekOption({ role, entry, currentReportId, locale, currentLabel }),
  );
}

// A lead writes into a product, so one whose next-week field is on the page as
// the palette opens offers that field too.
function withNextWeek(
  options: readonly QuickJumpOption[],
  t: AppTranslator<"keyboard">,
): readonly QuickJumpOption[] {
  return options.flatMap((option) => {
    const writable =
      option.group === "products" && hasNewRecordField({ id: option.id, week: "next" });
    if (!writable) return [option];
    const label = t("quickJump.nextWeek", { name: option.label });
    return [option, { ...option, id: `${option.id}:next`, label, week: "next" as const }];
  });
}

function buildQuickJumpOptions(request: OptionsRequest): readonly QuickJumpOption[] {
  const { role, queryClient, trpc, pathname, t, tNav } = request;
  const pages = pageOptions(role, tNav);
  const weeks = weekOptions(request);
  const reportId = shownReportId({ role, pathname, queryClient, trpc });
  const reportOptions =
    reportId === null ? [] : reportOptionsFromCache({ role, reportId, queryClient, trpc });
  return [
    ...pages,
    ...weeks,
    ...(role === "lead" ? withNextWeek(reportOptions, t) : reportOptions),
  ];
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
