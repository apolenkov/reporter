"use client";

import type { FailedJob, QueueName } from "@weeklyreport/shared";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { TabHeader, TabSearch } from "../../../../shared/ui/tabs/tab-header";
import { JobsSkeleton } from "../admin-tabs-mobile-select/jobs-skeleton";
import { JobsTableRow } from "../jobs-tab/jobs-table-row";

interface JobsTabViewProps {
  readonly queue: QueueName;
  readonly jobs: readonly FailedJob[];
  readonly filteredJobs: readonly FailedJob[];
  readonly isLoading: boolean;
  readonly isError: boolean;
  readonly error: Readonly<{ message: string }> | null;
  readonly hasNextPage: boolean;
  readonly isFetchingNextPage: boolean;
  readonly fetchNextPage: () => void;
  readonly search: string;
  readonly onSearchChange: (value: string) => void;
  readonly expanded: ReadonlySet<string>;
  readonly retryingId: string | null;
  readonly retryPending: boolean;
  readonly removingId: string | null;
  readonly removePending: boolean;
  readonly onToggleExpand: (jobId: string) => void;
  readonly onRetry: (jobId: string) => void;
  readonly onRemove: (jobId: string) => void;
}

function JobsErrorState({ message }: { readonly message: string }) {
  const t = useTranslations("adminOps");
  return (
    <div
      role="alert"
      data-testid="jobs-error-state"
      className="rounded-[var(--radius)] border border-[var(--color-destructive)] bg-[var(--color-status-blocked-bg)] p-4 text-sm text-[var(--color-destructive)]"
    >
      {t("jobs.loadError", { message })}
    </div>
  );
}

function JobsEmptyState({
  queue,
  queueIsClean,
}: {
  readonly queue: QueueName;
  readonly queueIsClean: boolean;
}) {
  const t = useTranslations("adminOps");
  return (
    <div
      data-testid="jobs-empty-state"
      className="rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface-empty)] p-8 text-center text-sm text-[var(--color-muted-foreground)]"
    >
      {queueIsClean ? t(`jobs.queues.${queue}.empty`) : t("jobs.emptySearch")}
    </div>
  );
}

function JobsListState({
  isLoading,
  isError,
  error,
  jobs,
  filteredJobs,
  queue,
}: Pick<JobsTabViewProps, "isLoading" | "isError" | "error" | "jobs" | "filteredJobs" | "queue">) {
  const t = useTranslations("adminOps");
  if (isLoading) return <JobsSkeleton />;
  if (isError) {
    return <JobsErrorState message={error?.message ?? t("jobs.unknownError")} />;
  }
  if (filteredJobs.length === 0) {
    return <JobsEmptyState queue={queue} queueIsClean={jobs.length === 0} />;
  }
  return null;
}

const HEAD_CELL_CLASSNAME = "px-4 py-3 font-semibold text-[var(--color-foreground)]";

function JobsTable({
  jobs,
  expanded,
  retryingId,
  retryPending,
  removingId,
  removePending,
  onToggleExpand,
  onRetry,
  onRemove,
}: Pick<
  JobsTabViewProps,
  | "jobs"
  | "expanded"
  | "retryingId"
  | "retryPending"
  | "removingId"
  | "removePending"
  | "onToggleExpand"
  | "onRetry"
  | "onRemove"
>) {
  const t = useTranslations("adminOps");
  return (
    <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--color-border)] shadow-[var(--shadow-card-resting)]">
      <table className="w-full text-left text-sm" data-testid="jobs-table">
        <thead>
          <tr className="border-b border-[var(--color-border)] bg-[var(--color-background)]">
            <th className={HEAD_CELL_CLASSNAME}>{t("jobs.colId")}</th>
            <th className={HEAD_CELL_CLASSNAME}>{t("jobs.colName")}</th>
            <th className={HEAD_CELL_CLASSNAME}>{t("jobs.colAttempts")}</th>
            <th className={HEAD_CELL_CLASSNAME}>{t("jobs.colError")}</th>
            <th className={HEAD_CELL_CLASSNAME}>{t("jobs.colTime")}</th>
            <th className={`${HEAD_CELL_CLASSNAME} text-right`}>{t("jobs.colActions")}</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <JobsTableRow
              key={job.id}
              job={job}
              isExpanded={expanded.has(job.id)}
              isRetrying={retryingId === job.id && retryPending}
              retryDisabled={retryPending || removePending}
              onToggleExpand={onToggleExpand}
              onRetry={onRetry}
              onRemove={onRemove}
              isRemoving={removingId === job.id && removePending}
              removeDisabled={removePending || retryPending}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function JobsLoadMore({
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: Pick<JobsTabViewProps, "hasNextPage" | "isFetchingNextPage" | "fetchNextPage">) {
  const t = useTranslations("adminOps");
  if (!hasNextPage) return null;
  return (
    <div className="flex justify-center">
      <button
        type="button"
        onClick={fetchNextPage}
        disabled={isFetchingNextPage}
        className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-background)] px-4 py-2 text-sm text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
      >
        {isFetchingNextPage ? t("jobs.loading") : t("jobs.loadMore")}
      </button>
    </div>
  );
}

function jobsCount(
  props: Pick<JobsTabViewProps, "isLoading" | "search" | "filteredJobs" | "jobs" | "hasNextPage">,
  t: AppTranslator<"adminOps">,
): string {
  if (props.isLoading) return t("jobs.loading");
  const loaded = props.hasNextPage
    ? t("jobs.loadedCountMore", { count: props.jobs.length })
    : t("jobs.loadedCount", { count: props.jobs.length });
  if (props.search.trim() !== "") {
    return t("jobs.matchesCount", { matches: props.filteredJobs.length, loaded });
  }
  return loaded;
}

export function JobsTabView(props: JobsTabViewProps): JSX.Element {
  const t = useTranslations("adminOps");
  return (
    <div className="space-y-4" data-testid="jobs-tab">
      <TabHeader
        title={t("jobs.title")}
        description={t(`jobs.queues.${props.queue}.description`)}
        count={jobsCount(props, t)}
        search={
          <TabSearch
            value={props.search}
            onChange={props.onSearchChange}
            placeholder={t("jobs.searchPlaceholder")}
            testId="jobs-search"
            ariaLabel={t("jobs.searchAria")}
            // R54: nothing to search in an empty queue.
            disabled={
              !props.isLoading && !props.isError && props.jobs.length === 0 && props.search === ""
            }
          />
        }
      />
      <JobsListState {...props} />
      {props.filteredJobs.length > 0 && <JobsTable {...props} jobs={props.filteredJobs} />}
      <JobsLoadMore {...props} />
    </div>
  );
}
