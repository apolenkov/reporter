"use client";

import {
  type QueryClient,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  EMAIL_REMINDER_QUEUE_NAME,
  type FailedJob,
  QUEUE_NAMES,
  type QueueName,
} from "@weeklyreport/shared";
import { type ComponentProps, type JSX, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { formatClientErrorMessage } from "../../../../shared/lib/errors/client-error-reporting";
import { useUrlFilters } from "../../../../shared/lib/navigation/use-url-filters";
import type { TRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { truncate } from "../../model/action-log-format";
import { JobsTabView } from "../jobs/jobs-tab-view";
import { formatFailedJobTime } from "./jobs-table-row";

const DEFAULT_QUEUE: QueueName = EMAIL_REMINDER_QUEUE_NAME;
const MAX_TOAST_ERROR_LENGTH = 80;

function jobToastFields(job: FailedJob, locale: AppLocale) {
  return {
    name: job.name,
    time: formatFailedJobTime(job.timestamp, locale),
    error: truncate(job.failedReason, MAX_TOAST_ERROR_LENGTH),
  };
}

interface RetryToast {
  readonly tone: "success" | "info";
  readonly message: string;
}

function retryToast(
  result: { readonly retried: boolean; readonly removed?: boolean; readonly reason?: string },
  job: FailedJob,
  locale: AppLocale,
  t: AppTranslator<"adminOps">,
): RetryToast {
  const fields = jobToastFields(job, locale);
  if (result.removed) {
    return {
      tone: "info",
      message: result.reason
        ? t("jobs.toastRemovedWithReason", { ...fields, reason: result.reason })
        : t("jobs.toastRemoved", fields),
    };
  }
  if (result.retried) return { tone: "success", message: t("jobs.toastQueued", fields) };
  // The job no longer exists (e.g. pruned by removeOnFail or already retried
  // elsewhere). Surface as a soft warning, not an error.
  return { tone: "info", message: t("jobs.toastMissing", fields) };
}

const JOBS_URL_FIELDS = [
  { name: "search", param: "jobsSearch", fallback: "" },
  { name: "queue", param: "jobsQueue", fallback: "", allowedValues: QUEUE_NAMES },
] as const;

function queueFromValue(value: string): QueueName | undefined {
  return QUEUE_NAMES.find((name) => name === value);
}

interface FailedJobsPagination {
  readonly jobs: readonly FailedJob[];
  readonly isLoading: boolean;
  readonly query: ComponentProps<typeof JobsTabView>["query"];
  readonly hasNextPage: boolean;
  readonly isFetchingNextPage: boolean;
  readonly fetchNextPage: () => void;
}

// Cursor-paginated over the full failed set: the API defaults to 50 rows per
// page, so a single query would leave every older failure unreachable.
function useFailedJobsPagination(queue: QueueName): FailedJobsPagination {
  const trpc = useTRPC();
  const query = useInfiniteQuery(
    trpc.admin.jobs.listFailed.infiniteQueryOptions(
      { queue },
      {
        getNextPageParam: (lastPage) => lastPage.nextCursor,
      },
    ),
  );
  useQueryErrorHandler(query, {
    component: "JobsTab",
    event: "admin.jobs.list_failed",
    procedure: "admin.jobs.listFailed",
    context: { queue },
  });
  const jobs = useMemo(
    () => query.data?.pages.flatMap((page) => page.jobs) ?? [],
    [query.data?.pages],
  );
  return {
    jobs,
    isLoading: query.isLoading,
    query,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: () => {
      void query.fetchNextPage();
    },
  };
}

function refreshFailedJobs(qc: QueryClient, trpc: TRPCProxy, queue: QueueName): void {
  void Promise.all([
    qc.invalidateQueries(trpc.admin.jobs.listFailed.infiniteQueryFilter({ queue })),
    qc.invalidateQueries(trpc.admin.dlqCount.pathFilter()),
  ]).catch(() => undefined);
}

// Retry of a single failed job plus the id currently in flight, so the row
// that was clicked is the only one showing a spinner.
function useRetryFailedJob(queue: QueueName) {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const retryMut = useMutation(trpc.admin.jobs.retryFailed.mutationOptions());

  return {
    retryingId,
    isPending: retryMut.isPending,
    retry: (job: FailedJob) => {
      setRetryingId(job.id);
      retryMut.mutate(
        { queue, jobId: job.id },
        {
          onSuccess: (result, variables) => {
            const outcome = retryToast(result, job, locale, t);
            if (outcome.tone === "success") toast.success(outcome.message);
            else toast.info(outcome.message);
            refreshFailedJobs(qc, trpc, variables.queue);
            setRetryingId(null);
          },
          onError: (err) => {
            toast.error(formatClientErrorMessage(t("jobs.toastRetryFailed"), err, locale));
            setRetryingId(null);
          },
        },
      );
    },
  };
}

function useRemoveFailedJob(onSuccess: () => void) {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  const [removingId, setRemovingId] = useState<string | null>(null);
  const removeMut = useMutation(trpc.admin.jobs.removeFailed.mutationOptions());

  return {
    removingId,
    isPending: removeMut.isPending,
    remove: (queue: QueueName, job: FailedJob) => {
      setRemovingId(job.id);
      removeMut.mutate(
        { queue, jobId: job.id },
        {
          onSuccess: (result, variables) => {
            const fields = jobToastFields(job, locale);
            if (result.removed) toast.success(t("jobs.toastRemoved", fields));
            else toast.info(t("jobs.toastMissing", fields));
            refreshFailedJobs(qc, trpc, variables.queue);
            setRemovingId(null);
            onSuccess();
          },
          onError: (err) => {
            toast.error(formatClientErrorMessage(t("jobs.toastRemoveFailed"), err, locale));
            setRemovingId(null);
          },
        },
      );
    },
  };
}

function useExpandedRows() {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  return {
    expanded,
    toggle: (jobId: string) => {
      setExpanded((prev) =>
        prev.has(jobId)
          ? new Set([...prev].filter((id) => id !== jobId))
          : new Set([...prev, jobId]),
      );
    },
    clear: () => setExpanded(new Set()),
  };
}

function useFilteredJobs(jobs: readonly FailedJob[], search: string) {
  return useMemo(() => {
    const needle = search.trim().toLowerCase();
    if (!needle) return jobs;
    return jobs.filter((job) =>
      [job.id, job.name, job.failedReason, String(job.attemptsMade)]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [jobs, search]);
}

// Opens on the first queue that has failed jobs (the tab badge counts every
// queue). Chosen once so a later count refresh never moves the list under the
// admin, e.g. after removing the last failure of the opened queue. A failed
// count pins the default queue. `settled` is false until one of the two
// happens, so the list shows its loading state instead of a premature
// "Queue is clean".
function useSelectedQueue(queueFromAddress: QueueName | undefined) {
  const trpc = useTRPC();
  const countQuery = useQuery(trpc.admin.dlqCount.queryOptions());
  const [chosen, setChosen] = useState<QueueName | null>(null);
  if (
    queueFromAddress === undefined &&
    chosen === null &&
    (countQuery.data || countQuery.isError)
  ) {
    setChosen(countQuery.data?.byQueue.find((entry) => entry.count > 0)?.queue ?? DEFAULT_QUEUE);
  }
  return {
    queue: queueFromAddress ?? chosen ?? DEFAULT_QUEUE,
    settled: queueFromAddress !== undefined || chosen !== null,
    counts: countQuery.data?.byQueue,
  };
}

function useQueueOptions(counts: readonly { queue: QueueName; count: number }[] | undefined) {
  const t = useTranslations("adminOps");
  return useMemo(() => {
    const countsByQueue = new Map(counts?.map((entry) => [entry.queue, entry.count]));
    return QUEUE_NAMES.map((name) => {
      const label = t(`jobs.queues.${name}.label`);
      const count = countsByQueue.get(name);
      return { value: name, label: count === undefined ? label : `${label} (${count})` };
    });
  }, [counts, t]);
}

export function JobsTab(): JSX.Element {
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  const locale = useAppLocale();
  const url = useUrlFilters(JOBS_URL_FIELDS);
  const queueFromAddress = queueFromValue(url.values.queue);
  const { queue, settled: queueSettled, counts } = useSelectedQueue(queueFromAddress);
  const queueOptions = useQueueOptions(counts);
  const [pendingRemoval, setPendingRemoval] = useState<{
    readonly queue: QueueName;
    readonly job: FailedJob;
  } | null>(null);
  const fetched = useFailedJobsPagination(queue);
  // Until the queue is settled the fetched list belongs to the placeholder
  // default queue, so it is neither shown nor counted as empty.
  const listQuery = queueSettled ? fetched : { ...fetched, jobs: [], isLoading: true };

  useEffect(() => {
    if (queueSettled && queueFromAddress === undefined) url.setFilter("queue", queue);
  }, [queueSettled, queueFromAddress, queue, url]);

  const search = url.values.search;
  const setSearch = (next: string): void => url.setFilter("search", next);
  const rows = useExpandedRows();
  const retry = useRetryFailedJob(queue);
  const remove = useRemoveFailedJob(() => setPendingRemoval(null));

  const filteredJobs = useFilteredJobs(listQuery.jobs, search);

  return (
    <div className="space-y-4">
      <JobsTabView
        {...listQuery}
        queue={queue}
        queueOptions={queueOptions}
        onQueueChange={(nextQueue) => {
          url.setFilter("queue", nextQueue);
          rows.clear();
        }}
        filteredJobs={filteredJobs}
        search={search}
        onSearchChange={setSearch}
        expanded={rows.expanded}
        retryingId={retry.retryingId}
        retryPending={retry.isPending}
        removingId={remove.removingId}
        removePending={remove.isPending}
        onToggleExpand={rows.toggle}
        onRetry={retry.retry}
        onRemove={(job) => setPendingRemoval({ queue, job })}
      />
      <ConfirmDeleteDialog
        open={pendingRemoval !== null}
        title={t("jobs.removeTitle")}
        preview={
          pendingRemoval ? t("jobs.removePreview", jobToastFields(pendingRemoval.job, locale)) : ""
        }
        consequence={t("jobs.removeConsequence")}
        confirmLabel={common("actions.remove")}
        reversible={false}
        isPending={remove.isPending}
        onConfirm={() => {
          if (pendingRemoval) {
            remove.remove(pendingRemoval.queue, pendingRemoval.job);
          }
        }}
        onCancel={() => setPendingRemoval(null)}
      />
    </div>
  );
}
