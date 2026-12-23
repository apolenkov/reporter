"use client";

import { useQuery } from "@tanstack/react-query";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import { useQueryErrorHandler } from "../../../shared/hooks/query/use-query-error-handler";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { TabCountPill } from "../../../shared/ui/tabs/tab-count-pill";

function formatReopenCountLabel(
  count: number,
  unavailable: boolean,
  t: AppTranslator<"leadRecords">,
): string {
  if (unavailable) return t("review.reopen.countUnavailable");
  return t("review.reopen.countPending", { count });
}

// Absolute corner badge (no layout shift on hydrate). No polling — refreshes
// on focus and after respondReopenRequest invalidates the query.
export function ReopenTabLabel(): JSX.Element {
  const t = useTranslations("leadRecords");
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
