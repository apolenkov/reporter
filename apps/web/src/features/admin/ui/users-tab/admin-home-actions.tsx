"use client";

import { useQuery } from "@tanstack/react-query";
import type { AdminSnapshot, PeriodListItem } from "@weeklyreport/shared";
import Link from "next/link";
import { type JSX, useId } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatPeriodLabel } from "../../../../shared/lib/format/format-date";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { ADMIN_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";

interface ActionItem {
  readonly key: string;
  readonly href: string;
  readonly label: string;
}

interface CountResult {
  readonly data: { readonly count: number } | undefined;
  readonly isError: boolean;
}

function confirmedCount(query: CountResult): number | undefined {
  return query.isError ? undefined : query.data?.count;
}

// The header owns these count reads. Period progress is requested only by the
// Periods tab. These disabled observers receive cache updates without fetching.
function useCachedAdminActions() {
  const trpc = useTRPC();
  const reopen = useQuery({ ...trpc.admin.pendingReopenCount.queryOptions(), enabled: false });
  const jobs = useQuery({ ...trpc.admin.dlqCount.queryOptions(), enabled: false });
  const periods = useQuery({
    ...trpc.admin.listPeriodsByState.queryOptions({ bucket: "active" }),
    enabled: false,
  });
  return {
    reopen: confirmedCount(reopen),
    jobs: confirmedCount(jobs),
    periods: periods.data?.periods,
  };
}

type SnapshotPeriod = AdminSnapshot["periods"][number];

function matchingProgress(period: SnapshotPeriod, rows: readonly PeriodListItem[] | undefined) {
  return rows?.find(
    (row) =>
      row.id === period.id &&
      row.periodState === "open" &&
      row.periodStart.getTime() === period.periodStart.getTime() &&
      row.periodEnd.getTime() === period.periodEnd.getTime(),
  );
}

function usePeriodActions(snapshot: AdminSnapshot, rows: readonly PeriodListItem[] | undefined) {
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  return snapshot.periods
    .filter((period) => period.periodState === "open")
    .map((period): ActionItem => {
      const customLabel = period.weekLabel?.trim();
      const label =
        customLabel === undefined || customLabel === ""
          ? formatPeriodLabel(period.periodStart, period.periodEnd, locale)
          : customLabel;
      const progress = matchingProgress(period, rows);
      return {
        key: period.id,
        href: `${ADMIN_ROUTE}?tab=periods`,
        label: progress
          ? t("home.lastKnownProgress", {
              period: label,
              submitted: progress.submittedCount,
              total: progress.totalCount,
            })
          : t("home.progressUnavailable", { period: label }),
      };
    });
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

function ActionLinks({ items }: { readonly items: readonly ActionItem[] }) {
  return (
    <ul className="flex flex-wrap gap-x-6 gap-y-1">
      {items.map((item) => (
        <li key={item.key} className="min-w-0">
          <Link
            href={item.href}
            className="inline-flex min-h-11 items-center break-words rounded-sm text-sm font-semibold text-foreground underline decoration-border underline-offset-4 hover:decoration-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {item.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

interface AdminHomeActionsProps {
  readonly snapshot: AdminSnapshot;
  readonly snapshotIsCurrent: boolean;
}

function ActionStatus({ message }: { readonly message: string }) {
  return (
    <p className="text-sm text-muted-foreground" data-testid="admin-home-actions">
      {message}
    </p>
  );
}

export function AdminHomeActions({
  snapshot,
  snapshotIsCurrent,
}: AdminHomeActionsProps): JSX.Element {
  const t = useTranslations("adminCore");
  const titleId = useId();
  const { reopen, jobs, periods } = useCachedAdminActions();
  const items = [...useCountActions(reopen, jobs), ...usePeriodActions(snapshot, periods)];
  const unavailable = reopen === undefined || jobs === undefined || !snapshotIsCurrent;
  const unavailableText = t("home.countsUnavailable");
  if (items.length === 0) {
    return <ActionStatus message={unavailable ? unavailableText : t("home.noActions")} />;
  }
  return (
    <section
      aria-labelledby={titleId}
      data-testid="admin-home-actions"
      className="space-y-1 rounded-lg border border-border bg-surface-empty p-3"
    >
      <h2 id={titleId} className="text-base font-semibold text-foreground">
        {t("home.title")}
      </h2>
      <ActionLinks items={items} />
      {unavailable && <p className="text-sm text-muted-foreground">{unavailableText}</p>}
    </section>
  );
}
