"use client";

import { useQuery } from "@tanstack/react-query";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { TabCountPill } from "../../../../shared/ui/tabs/tab-count-pill";

// DLQ depth is a background health signal; refresh its cached query on a slow poll.
const DLQ_COUNT_POLL_MS = 30_000;

function formatDlqCountLabel(
  count: number,
  unavailable: boolean,
  t: AppTranslator<"adminCore">,
): string {
  if (unavailable) return t("shell.dlqUnavailable");
  return t("shell.dlqFailedCount", { count });
}

// Count badge sits on the Jobs tab corner (not a page-header badge).
export function JobsTabLabel(): JSX.Element {
  const t = useTranslations("adminCore");
  const trpc = useTRPC();
  const countQuery = useQuery({
    ...trpc.admin.dlqCount.queryOptions(),
    refetchInterval: DLQ_COUNT_POLL_MS,
  });
  useQueryErrorHandler(countQuery, {
    component: "JobsTabLabel",
    event: "admin.dlq_count.load_failed",
    procedure: "admin.dlqCount",
  });

  const count = countQuery.data?.count ?? 0;
  const countLabel = formatDlqCountLabel(count, countQuery.isError, t);

  return (
    <span className="relative inline-flex items-center">
      <span>{t("shell.jobsTabBadge")}</span>
      <TabCountPill
        ariaLabel={countLabel}
        count={count}
        testId="jobs-tab-count"
        unavailable={countQuery.isError}
      />
    </span>
  );
}
