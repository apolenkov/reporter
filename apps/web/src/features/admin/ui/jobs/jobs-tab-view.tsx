"use client";

import type { FailedJob, QueueName } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import { Table, TableHead, TableHeader, TableRow } from "@weeklyreport/ui/components/ui/data/table";
import type { ComponentProps, JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { LoadProblem } from "../../../../shared/ui/feedback/stale-data/load-problem";
import { TabFilter, TabHeader, TabSearch } from "../../../../shared/ui/tabs/tab-header";
import { JobsSkeleton } from "../admin-tabs-mobile-select/jobs-skeleton";
import { JobsTableRow } from "../jobs-table-row/jobs-table-row";

interface QueueOption {
  readonly value: QueueName;
  readonly label: string;
}

interface JobsTabViewProps {
  readonly timeZone: string;
  readonly queue: QueueName;
  readonly queueOptions: readonly QueueOption[];
  readonly onQueueChange: (queue: QueueName) => void;
  readonly jobs: readonly FailedJob[];
  readonly filteredJobs: readonly FailedJob[];
  readonly isLoading: boolean;
  readonly query: ComponentProps<typeof LoadProblem>["query"] & {
    readonly isFetchNextPageError: boolean;
  };
  readonly hasNextPage: boolean;
  readonly isFetchingNextPage: boolean;
  readonly fetchNextPage: () => void;
  readonly search: string;
  readonly onSearchChange: (value: string) => void;
  readonly retryingId: string | null;
  readonly retryPending: boolean;
  readonly removingId: string | null;
  readonly removePending: boolean;
  readonly onRetry: (job: FailedJob) => void;
  readonly onRemove: (job: FailedJob) => void;
}

function JobsEmptyState({
  queue,
  queueIsClean,
  hasNextPage,
}: {
  readonly queue: QueueName;
  readonly queueIsClean: boolean;
  readonly hasNextPage: boolean;
}) {
  const t = useTranslations("adminOps");
  const completeTitle = queueIsClean ? t(`jobs.queues.${queue}.empty`) : t("jobs.emptySearch");
  return (
    <EmptyState
      data-testid="jobs-empty-state"
      title={hasNextPage ? t("jobs.partialSearch") : completeTitle}
    />
  );
}

function JobsListState({
  isLoading,
  query,
  jobs,
  filteredJobs,
  queue,
  hasNextPage,
}: Pick<
  JobsTabViewProps,
  "isLoading" | "query" | "jobs" | "filteredJobs" | "queue" | "hasNextPage"
>) {
  if (isLoading) return <JobsSkeleton />;
  if (query.data === undefined || filteredJobs.length > 0) return null;
  if (query.isError && jobs.length === 0) return null;
  return (
    <JobsEmptyState queue={queue} queueIsClean={jobs.length === 0} hasNextPage={hasNextPage} />
  );
}

type JobsTableProps = Pick<
  JobsTabViewProps,
  | "jobs"
  | "timeZone"
  | "retryingId"
  | "retryPending"
  | "removingId"
  | "removePending"
  | "onRetry"
  | "onRemove"
>;

function JobsTableHead() {
  const t = useTranslations("adminOps");
  return (
    <TableHeader className="max-sm:sr-only">
      <TableRow>
        <TableHead>{t("jobs.colAttempts")}</TableHead>
        <TableHead>{t("jobs.colError")}</TableHead>
        <TableHead>{t("jobs.colTime")}</TableHead>
        <TableHead className="text-right">{t("jobs.colActions")}</TableHead>
        <TableHead className="text-right">{t("jobs.colDetails")}</TableHead>
      </TableRow>
    </TableHeader>
  );
}

function JobsTable(props: JobsTableProps) {
  const { jobs, retryingId, retryPending, removingId, removePending } = props;
  const t = useTranslations("adminOps");
  return (
    <Table label={t("jobs.title")} data-testid="jobs-table" className="max-sm:block">
      <caption className="sr-only">{t("jobs.caption")}</caption>
      <JobsTableHead />
      <tbody className="max-sm:block">
        {jobs.map((job) => (
          <JobsTableRow
            key={job.id}
            job={job}
            timeZone={props.timeZone}
            isRetrying={retryingId === job.id && retryPending}
            retryDisabled={retryPending || removePending}
            onRetry={props.onRetry}
            onRemove={props.onRemove}
            isRemoving={removingId === job.id && removePending}
            removeDisabled={removePending || retryPending}
          />
        ))}
      </tbody>
    </Table>
  );
}

function JobsLoadMore({
  query,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
}: Pick<JobsTabViewProps, "query" | "hasNextPage" | "isFetchingNextPage" | "fetchNextPage">) {
  const t = useTranslations("adminOps");
  const common = useTranslations("common");
  const label = query.isFetchNextPageError ? common("actions.retry") : t("jobs.loadMore");
  if (!hasNextPage) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {query.isFetchNextPageError && (
        <p role="alert" className="text-sm text-[var(--color-destructive)]">
          {t("jobs.loadMoreError")}
        </p>
      )}
      <Button
        type="button"
        variant="outline"
        onClick={fetchNextPage}
        busy={isFetchingNextPage}
        pendingLabel={t("jobs.loading")}
      >
        {label}
      </Button>
    </div>
  );
}

function jobsCount(props: JobsTabViewProps, t: AppTranslator<"adminOps">): JSX.Element | null {
  if (!props.isLoading && props.jobs.length === 0) return null;
  return (
    <span className="min-w-0 max-sm:grid max-sm:min-h-[2lh] max-sm:items-center">
      {jobsCountLabel(props, t)}
    </span>
  );
}

function jobsCountLabel(props: JobsTabViewProps, t: AppTranslator<"adminOps">): string {
  if (props.isLoading) return t("jobs.loading");
  const loaded = props.hasNextPage
    ? t("jobs.loadedCountMore", { count: props.jobs.length })
    : t("jobs.loadedCount", { count: props.jobs.length });
  if (props.search.trim() !== "") {
    return t("jobs.matchesCount", { matches: props.filteredJobs.length, loaded });
  }
  return loaded;
}

function isEmptyQueue(props: JobsTabViewProps) {
  return (
    !props.isLoading &&
    !props.query.isError &&
    props.query.data !== undefined &&
    props.jobs.length === 0 &&
    !props.hasNextPage &&
    props.search.trim() === ""
  );
}

function JobsSearch(props: JobsTabViewProps) {
  const t = useTranslations("adminOps");
  return (
    <div className="flex min-w-0 flex-col gap-2 md:flex-row md:items-end md:gap-3">
      <TabFilter
        fitOptions
        value={props.queue}
        onChange={(value) => {
          props.onQueueChange(value as QueueName);
        }}
        options={props.queueOptions}
        testId="jobs-queue-filter"
        label={t("jobs.queueLabel")}
      />
      <TabSearch
        value={props.search}
        onChange={props.onSearchChange}
        placeholder={t("jobs.searchPlaceholder")}
        testId="jobs-search"
        ariaLabel={t("jobs.searchAria")}
        disabled={isEmptyQueue(props)}
      />
    </div>
  );
}

export function JobsTabView(props: JobsTabViewProps): JSX.Element {
  const site = useTranslations("site");
  const t = useTranslations("adminOps");
  return (
    <div className="space-y-4" data-testid="jobs-tab">
      <TabHeader
        title={t("jobs.title")}
        description={t(`jobs.queues.${props.queue}.description`)}
        count={jobsCount(props, t)}
        actions={
          <a href="/pdf-exports" className="inline-flex min-h-11 items-center underline">
            {site("pdf.openPdfExports")}
          </a>
        }
        search={<JobsSearch {...props} />}
      />
      {!props.query.isFetchNextPageError && (
        <LoadProblem query={props.query} title={t("jobs.loadError")} />
      )}
      <JobsListState {...props} />
      {props.filteredJobs.length > 0 && <JobsTable {...props} jobs={props.filteredJobs} />}
      <JobsLoadMore {...props} />
    </div>
  );
}
