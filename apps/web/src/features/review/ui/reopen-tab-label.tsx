"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import { useQueryErrorHandler } from "../../../shared/hooks/query/use-query-error-handler";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { TabCountPill } from "../../../shared/ui/tabs/tab-count-pill";
import type { ReopenFilterStatus } from "./section-verdict-control/use-reopen-tab-state";

const FILTERS: readonly ReopenFilterStatus[] = ["pending", "approved", "rejected", "all"];

const FILTER_LABEL_KEYS = {
  pending: "review.reopen.pending",
  approved: "review.reopen.approved",
  rejected: "review.reopen.rejected",
  all: "review.reopen.all",
} as const;

// A filter button command bound to its own status value.
function filterPicker(
  onChange: (next: ReopenFilterStatus) => void,
  value: ReopenFilterStatus,
): () => void {
  return () => {
    onChange(value);
  };
}

export function ReopenFilterBar({
  filter,
  onChange,
}: {
  readonly filter: ReopenFilterStatus;
  readonly onChange: (next: ReopenFilterStatus) => void;
}): JSX.Element {
  const t = useTranslations("leadRecords");
  const filterLabel = (value: ReopenFilterStatus) => t(FILTER_LABEL_KEYS[value]);
  return (
    <div className="grid w-full max-w-full grid-cols-2 gap-1 rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-1 sm:inline-flex sm:w-auto sm:flex-wrap">
      {FILTERS.map((value) => (
        <Button
          key={value}
          type="button"
          variant="bare"
          onClick={filterPicker(onChange, value)}
          className={`min-h-11 w-full justify-center rounded-[var(--radius-pill)] px-3 py-1.5 text-compact font-semibold transition-colors sm:w-auto ${
            filter === value
              ? "bg-[var(--color-brand-accent)] text-[var(--color-primary-foreground)]"
              : "text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-hover)]"
          }`}
          aria-pressed={filter === value}
        >
          {filterLabel(value)}
        </Button>
      ))}
    </div>
  );
}

interface ReopenCountState {
  readonly isPending: boolean;
  readonly hasNextPage: boolean;
  readonly count: number;
}

export function reopenCountLabel(
  { isPending, hasNextPage, count }: ReopenCountState,
  t: AppTranslator<"leadRecords">,
): string {
  if (isPending) return t("review.reopen.countLoading");
  if (hasNextPage) return t("review.reopen.countLoaded", { count });
  return t("review.reopen.countRequests", { count });
}

export function emptyStateMessage(
  hasSearch: boolean,
  filter: ReopenFilterStatus,
  t: AppTranslator<"leadRecords">,
): string {
  if (hasSearch) return t("review.reopen.emptySearch");
  return filter === "pending" ? t("review.reopen.emptyPending") : t("review.reopen.emptyOther");
}

function formatReopenCountLabel(
  count: number,
  unavailable: boolean,
  t: AppTranslator<"leadRecords">,
): string {
  if (unavailable) return t("review.reopen.countUnavailable");
  return t("review.reopen.countPending", { count });
}

// No polling — refreshes on focus and after respondReopenRequest invalidates the
// query.
function usePendingReopenCount() {
  const trpc = useTRPC();
  const countQuery = useQuery(
    trpc.admin.pendingReopenCount.queryOptions(undefined, {
      refetchOnWindowFocus: true,
      staleTime: 15_000,
    }),
  );
  useQueryErrorHandler(countQuery, {
    component: "ReopenTabLabel",
    event: "admin.pending_reopen_count.load_failed",
    procedure: "admin.pendingReopenCount",
  });
  return countQuery;
}

// Absolute corner badge (no layout shift on hydrate).
export function ReopenTabLabel(): JSX.Element {
  const t = useTranslations("leadRecords");
  const countQuery = usePendingReopenCount();

  const count = countQuery.data?.count ?? 0;
  const countLabel = formatReopenCountLabel(count, countQuery.isError, t);

  return (
    <span className="relative inline-flex items-center">
      <span>{t("review.reopen.tabBadge")}</span>
      <TabCountPill
        ariaLabel={countLabel}
        count={count}
        testId="reopen-tab-count"
        unavailable={countQuery.isError}
        // Red is for the failed load; a number that loaded is only information.
        tone={countQuery.isError ? "destructive" : "neutral"}
      />
    </span>
  );
}
