"use client";

import { useQuery } from "@tanstack/react-query";
import type { PeriodListItem } from "@weeklyreport/shared";
import type { ComponentProps, JSX } from "react";

import { useAppLocale } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { publicationFacts, PublishConfirmDialog } from "./publish-confirm-dialog";

type PublishConfirmDialogProps = ComponentProps<typeof PublishConfirmDialog>;

function freshData<T>(query: {
  readonly isFetchedAfterMount: boolean;
  readonly isError: boolean;
  readonly data: T;
}): T | undefined {
  return query.isFetchedAfterMount && !query.isError ? query.data : undefined;
}

// The list row carries no approvals or return requests, so the dialog reads
// the same report model as the report page, and reads it again on every open:
// an admin must not confirm yesterday's counts.
function usePublicationFacts(reportId: string): PublishConfirmDialogProps["state"] {
  const locale = useAppLocale();
  const trpc = useTRPC();
  const query = useQuery({
    ...trpc.weeklyReport.get.queryOptions({ reportId }),
    refetchOnMount: "always",
  });
  useQueryErrorHandler(query, {
    component: "PeriodPublishDialog",
    context: { reportId },
    event: "period.publish_readiness.load_failed",
    procedure: "weeklyReport.get",
  });
  // Only a load that succeeded in this open counts. Offline, or while a failed
  // load is repeated, the cache may still hold the counts of an earlier open.
  const isPaused = query.fetchStatus === "paused";
  const report = freshData(query);

  if (query.isError && !query.isFetching) {
    return { status: "error", onReload: () => void query.refetch() };
  }
  if (report?.status === "active") {
    return { status: "ready", facts: publicationFacts(report, locale) };
  }
  return isPaused || report
    ? { status: "error", onReload: () => void query.refetch() }
    : { status: "loading" };
}

export function PeriodPublishDialog({
  row,
  ...dialog
}: { readonly row: PeriodListItem } & Pick<
  PublishConfirmDialogProps,
  "periodLabel" | "isPending" | "failure" | "onConfirm" | "onCancel"
>): JSX.Element {
  const state = usePublicationFacts(row.id);
  return <PublishConfirmDialog open testId="periods-publish-dialog" state={state} {...dialog} />;
}
