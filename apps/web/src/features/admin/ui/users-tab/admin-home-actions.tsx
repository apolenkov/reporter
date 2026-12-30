"use client";

import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import Link from "next/link";
import { type JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatPeriodLabel, formatWeekLabel } from "../../../../shared/lib/format/format-date";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { ADMIN_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";

interface ActionItem {
  readonly key: string;
  readonly href: string;
  readonly label: string;
}

// The tab strip fetches both counts. Only open periods need a new read.
function useAdminActions() {
  const trpc = useTRPC();
  const reopen = useQuery({ ...trpc.admin.pendingReopenCount.queryOptions(), enabled: false });
  const jobs = useQuery({ ...trpc.admin.dlqCount.queryOptions(), enabled: false });
  const { periods, weeks } = usePeriodActions();
  const queries = [reopen, jobs, periods];
  const counts = useCountActions(
    reopen.isError ? undefined : reopen.data?.count,
    jobs.isError ? undefined : jobs.data?.count,
  );
  return {
    failed: queries.some((query) => query.isError),
    // A failed refresh is already told once, above the page.
    unavailable: queries.some((query) => query.isError && query.data === undefined),
    pending: queries.some((query) => query.isPending),
    items: [...counts, ...weeks],
  };
}

export function usePeriodActions(): {
  readonly periods: Pick<UseQueryResult, "isError" | "isPending" | "data">;
  readonly weeks: readonly ActionItem[];
} {
  const trpc = useTRPC();
  const periods = useQuery(trpc.admin.listPeriodsByState.queryOptions({ bucket: "open" }));
  const rows = periods.isError ? undefined : periods.data?.periods;
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  const weeks = (rows ?? [])
    .filter((row) => row.submittedCount < row.totalCount)
    .map((row) => ({
      key: row.id,
      href: `${ADMIN_ROUTE}?tab=periods&periodsSearch=${encodeURIComponent(formatPeriodLabel(row.periodStart, row.periodEnd, locale))}`,
      label: t("home.progress", {
        period: formatWeekLabel(row.periodStart, locale),
        submitted: row.submittedCount,
        total: row.totalCount,
      }),
    }));
  return { periods, weeks };
}

function useCountActions(reopen: number | undefined, jobs: number | undefined): ActionItem[] {
  const t = useTranslations("adminCore");
  const items: ActionItem[] = [];
  if (reopen !== undefined && reopen > 0) {
    items.push({
      key: "reopen",
      href: `${ADMIN_ROUTE}?tab=reopen`,
      label: t("shell.reopenPendingCount", { count: reopen }),
    });
  }
  if (jobs !== undefined && jobs > 0) {
    items.push({
      key: "jobs",
      href: `${ADMIN_ROUTE}?tab=jobs`,
      label: t("home.failedJobs", { count: jobs }),
    });
  }
  return items;
}

const LINE = "hidden min-h-11 xl:min-h-6 flex-wrap items-center gap-x-5 text-sm sm:flex xl:mb-1";
const SUMMARY = "admin-home-actions";

function ActionLinks({ items }: { readonly items: readonly ActionItem[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-1">
      {items.map((item) => (
        <li
          key={item.key}
          className={item.key === "jobs" || item.key === "reopen" ? "hidden xl:block" : "min-w-0"}
        >
          <Link
            href={item.href}
            className="inline-flex min-h-11 xl:min-h-6 items-center break-words rounded-sm font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function AdminHomeActions(): JSX.Element {
  const t = useTranslations("adminCore");
  const { items, failed, unavailable, pending } = useAdminActions();
  const silent = failed ? items.length === 0 && !unavailable : pending;
  if (silent) return <div className={LINE} data-testid={SUMMARY} aria-busy="true" />;
  if (items.length === 0 && !failed) {
    return (
      <p className={`${LINE} text-muted-foreground`} data-testid={SUMMARY}>
        {t("home.noActions")}
      </p>
    );
  }
  return (
    <section aria-label={t("home.title")} data-testid={SUMMARY} className={LINE}>
      {items.length > 0 && <ActionLinks items={items} />}
      {unavailable && (
        <p className="text-muted-foreground" role="status">
          {t("home.countsUnavailable")}
        </p>
      )}
    </section>
  );
}
