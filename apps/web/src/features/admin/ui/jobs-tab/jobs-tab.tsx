"use client";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  EMAIL_REMINDER_QUEUE_NAME,
  type FailedJob,
  QUEUE_NAMES,
  type QueueName,
} from "@weeklyreport/shared";
import {
  type ComponentProps,
  type JSX,
  type RefObject,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { useUrlFilters } from "../../../../shared/lib/navigation/use-url-filters";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { JobsTabView } from "../jobs/jobs-tab-view";
import { jobToastFields, useRemoveFailedJob, useRetryFailedJob } from "./use-failed-job-actions";

const DEFAULT_QUEUE: QueueName = EMAIL_REMINDER_QUEUE_NAME;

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
  const jobs = useMemo(() => query.data?.pages.flatMap((p) => p.jobs) ?? [], [query.data?.pages]);
  return {
    jobs,
    isLoading: query.isLoading,
    query,
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: () => {
      void query.fetchNextPage({ cancelRefetch: false });
    },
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

function useQueueSelection() {
  const url = useUrlFilters(JOBS_URL_FIELDS);
  const queueFromAddress = queueFromValue(url.values.queue);
  const { queue, settled, counts } = useSelectedQueue(queueFromAddress);
  const queueOptions = useQueueOptions(counts);
  return { url, queueFromAddress, queue, queueSettled: settled, queueOptions };
}

function useListedJobs({
  url,
  queueFromAddress,
  queue,
  queueSettled,
}: ReturnType<typeof useQueueSelection>) {
  const fetched = useFailedJobsPagination(queue);
  // Until the queue is settled the fetched list belongs to the placeholder
  // default queue, so it is neither shown nor counted as empty.
  const listQuery = queueSettled ? fetched : { ...fetched, jobs: [], isLoading: true };

  useEffect(() => {
    if (queueSettled && queueFromAddress === undefined) url.setFilter("queue", queue);
  }, [queueSettled, queueFromAddress, queue, url]);
  return listQuery;
}

interface PendingRemoval {
  readonly queue: QueueName;
  readonly job: FailedJob;
}

interface RemoveJobDialogProps {
  readonly pending: PendingRemoval | null;
  readonly timeZone: string;
  readonly isPending: boolean;
  readonly onRemove: (queue: QueueName, job: FailedJob) => void;
  readonly onCancel: () => void;
  readonly restoreFocusRef: RefObject<HTMLElement | null>;
}

function RemoveJobDialog({
  pending,
  timeZone,
  isPending,
  onRemove,
  onCancel,
  restoreFocusRef,
}: RemoveJobDialogProps) {
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  const locale = useAppLocale();
  return (
    <ConfirmDeleteDialog
      open={pending !== null}
      title={t("jobs.removeTitle")}
      preview={
        pending ? t("jobs.removePreview", jobToastFields(pending.job, locale, timeZone)) : ""
      }
      consequence={t("jobs.removeConsequence")}
      confirmLabel={common("actions.delete")}
      reversible={false}
      isPending={isPending}
      onConfirm={() => {
        if (pending) onRemove(pending.queue, pending.job);
      }}
      onCancel={onCancel}
      triggerRef={restoreFocusRef}
    />
  );
}

function useJobRemoval(
  timeZone: string,
  resetFocus: () => void,
  focusQueueAfterRemoval: () => void,
) {
  const [pendingRemoval, setPendingRemoval] = useState<PendingRemoval | null>(null);
  const clearPendingRemoval = () => {
    setPendingRemoval(null);
  };
  const openRemoval = (pending: PendingRemoval) => {
    resetFocus();
    setPendingRemoval(pending);
  };
  const remove = useRemoveFailedJob(() => {
    focusQueueAfterRemoval();
    clearPendingRemoval();
  }, timeZone);
  return { pendingRemoval, openRemoval, clearPendingRemoval, remove };
}

function useJobsTab(timeZone: string, resetFocus: () => void, focusQueueAfterRemoval: () => void) {
  const selection = useQueueSelection();
  const listQuery = useListedJobs(selection);
  const search = selection.url.values.search;
  const retry = useRetryFailedJob(selection.queue, timeZone);
  const filteredJobs = useFilteredJobs(listQuery.jobs, search);
  const removal = useJobRemoval(timeZone, resetFocus, focusQueueAfterRemoval);
  return { ...selection, ...removal, listQuery, search, retry, filteredJobs };
}

function addressHandlers(url: ReturnType<typeof useQueueSelection>["url"]) {
  return {
    onQueueChange: (queue: QueueName) => {
      url.setFilter("queue", queue);
    },
    onSearchChange: (search: string) => {
      url.setFilter("search", search);
    },
  };
}

function JobsList({
  tab,
  timeZone,
}: {
  readonly tab: ReturnType<typeof useJobsTab>;
  readonly timeZone: string;
}) {
  const { queue, url, retry, remove } = tab;
  return (
    <JobsTabView
      {...tab.listQuery}
      timeZone={timeZone}
      queue={queue}
      queueOptions={tab.queueOptions}
      {...addressHandlers(url)}
      filteredJobs={tab.filteredJobs}
      search={tab.search}
      retryingId={retry.retryingId}
      retryPending={retry.isPending}
      removingId={remove.removingId}
      removePending={remove.isPending}
      onRetry={retry.retry}
      onRemove={(job) => {
        tab.openRemoval({ queue, job });
      }}
    />
  );
}

export function JobsTab({ timeZone }: { readonly timeZone: string }): JSX.Element {
  const listRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const resetFocus = () => {
    restoreFocusRef.current = null;
  };
  const focusQueueAfterRemoval = () => {
    // The original row can disappear after the dialog has already closed.
    restoreFocusRef.current =
      listRef.current?.querySelector<HTMLSelectElement>('[data-testid="jobs-queue-filter"]') ??
      null;
  };
  const tab = useJobsTab(timeZone, resetFocus, focusQueueAfterRemoval);
  return (
    <div ref={listRef} className="space-y-4">
      <JobsList tab={tab} timeZone={timeZone} />
      <RemoveJobDialog
        pending={tab.pendingRemoval}
        timeZone={timeZone}
        isPending={tab.remove.isPending}
        onRemove={tab.remove.remove}
        onCancel={tab.clearPendingRemoval}
        restoreFocusRef={restoreFocusRef}
      />
    </div>
  );
}
