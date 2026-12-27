"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import type { PdfRecoveryJob } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import { Table, TableHead, TableHeader, TableRow } from "@weeklyreport/ui/components/ui/data/table";
import Link from "next/link";
import { type JSX, useMemo } from "react";

import { useTranslations } from "../../../i18n/provider";
import { useQueryErrorHandler } from "../../../shared/hooks/query/use-query-error-handler";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { LoadProblem } from "../../../shared/ui/feedback/stale-data/load-problem";
import { TabHeader } from "../../../shared/ui/tabs/tab-header";
import {
  type PdfRecoveryRetry,
  useRetryPdfRecovery,
} from "./pdf-export-job/use-pdf-recovery-retry";
import { PdfRecoveryRow } from "./pdf-recovery-row";

// DB-backed, not Redis-backed: a quarantined row's queue job may be gone.
// Cursor-paginated so every row stays reachable without loading the whole set.
function usePdfRecoveryList() {
  const trpc = useTRPC();
  const query = useInfiniteQuery(
    trpc.admin.jobs.listPdfRecovery.infiniteQueryOptions(
      {},
      { getNextPageParam: (lastPage) => lastPage.nextCursor },
    ),
  );
  useQueryErrorHandler(query, {
    component: "PdfRecoverySection",
    event: "admin.jobs.list_pdf_recovery",
    procedure: "admin.jobs.listPdfRecovery",
  });
  const jobs = useMemo(
    () => query.data?.pages.flatMap((page) => page.jobs) ?? [],
    [query.data?.pages],
  );
  return { query, jobs };
}

function PdfRecoveryLoadingState() {
  const t = useTranslations("site");
  return (
    <div
      className="overflow-x-auto rounded-[var(--radius)] border border-[var(--color-border)]"
      data-testid="pdf-recovery-loading"
      role="status"
      aria-label={t("pdf.loadingAria")}
      aria-live="polite"
    >
      <div className="w-full space-y-4 px-4 py-3">
        {Array.from({ length: 2 }, (_, row) => (
          <div
            key={row}
            className="h-4 w-full animate-pulse rounded bg-[var(--color-border)] motion-reduce:animate-none"
          />
        ))}
      </div>
    </div>
  );
}

function PdfRecoveryEmptyState() {
  const t = useTranslations("site");
  return <EmptyState data-testid="pdf-recovery-empty" title={t("pdf.empty")} />;
}

interface PdfRecoveryTableProps {
  readonly jobs: readonly PdfRecoveryJob[];
  readonly timeZone: string;
  readonly retryingId: string | null;
  readonly retryPending: boolean;
  readonly onRetry: (job: PdfRecoveryJob) => void;
}

function PdfRecoveryHeader() {
  const t = useTranslations("site");
  return (
    <TableHeader>
      <TableRow>
        <TableHead>{t("pdf.columns.report")}</TableHead>
        <TableHead>{t("pdf.columns.status")}</TableHead>
        <TableHead className="text-right">{t("pdf.columns.actions")}</TableHead>
      </TableRow>
    </TableHeader>
  );
}

function PdfRecoveryTable({ jobs, ...row }: PdfRecoveryTableProps) {
  const t = useTranslations("site");
  // Both durable terminal states are listed: failed (whose queue job may still
  // be retained or already pruned) and quarantined recovery_required rows.
  return (
    <Table label={t("pdf.failedTitle")} data-testid="pdf-recovery-table">
      <PdfRecoveryHeader />
      <tbody>
        {jobs.map((job) => (
          <PdfRecoveryRow key={job.jobId} job={job} {...row} />
        ))}
      </tbody>
    </Table>
  );
}

function LoadMoreButton({
  onClick,
  isFetching,
}: {
  readonly onClick: () => void;
  readonly isFetching: boolean;
}) {
  const t = useTranslations("site");
  return (
    <div className="flex justify-center">
      <Button
        type="button"
        variant="outline"
        busy={isFetching}
        pendingLabel={t("pdf.loading")}
        onClick={onClick}
      >
        {t("pdf.loadMore")}
      </Button>
    </div>
  );
}

function PdfRecoveryBody({
  list,
  jobs,
  retry,
}: {
  readonly list: ReturnType<typeof usePdfRecoveryList>["query"];
  readonly jobs: readonly PdfRecoveryJob[];
  readonly retry: PdfRecoveryRetry;
}): JSX.Element | null {
  if (list.isLoading) return <PdfRecoveryLoadingState />;
  if (list.data === undefined) return null;
  if (jobs.length === 0) return <PdfRecoveryEmptyState />;
  const timeZone = list.data.pages[0]?.organizationTimeZone;
  if (timeZone === undefined) return null;
  return (
    <PdfRecoveryTable
      jobs={jobs}
      timeZone={timeZone}
      retryingId={retry.retryingId}
      retryPending={retry.isPending}
      onRetry={retry.retry}
    />
  );
}

function RecoveryFooter() {
  const t = useTranslations("site");
  return (
    <p className="text-sm text-[var(--color-muted-foreground)]">
      {t.rich("pdf.footer", {
        link: (chunks) => (
          <Link
            href="/reports"
            className="font-semibold text-[var(--color-brand-accent)] underline underline-offset-2 hover:text-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
          >
            {chunks}
          </Link>
        ),
      })}
    </p>
  );
}

function RecoveryHeading({
  loaded,
  partial,
  embedded,
}: {
  readonly loaded: number | undefined;
  readonly partial: boolean;
  readonly embedded: boolean;
}) {
  const t = useTranslations("site");
  // No total until the last page: a partial count would understate the set.
  const count = partial && loaded !== undefined ? t("pdf.loadedMore", { count: loaded }) : loaded;
  return (
    <TabHeader
      title={t(embedded ? "pdf.durableFailedTitle" : "pdf.failedTitle")}
      description={t("pdf.failedDescription")}
      count={count}
      testId="failed-exports-tab-header"
    />
  );
}

interface PdfRecoverySectionProps {
  readonly embedded?: boolean;
}

// Redis payload validity is not visible to the client. Keep the canonical
// durable recovery action available even when a queue job has the same ID.
export function PdfRecoverySection({
  embedded = false,
}: PdfRecoverySectionProps = {}): JSX.Element | null {
  const { query: list, jobs } = usePdfRecoveryList();
  const retry = useRetryPdfRecovery(jobs, embedded);
  if (
    embedded &&
    list.data !== undefined &&
    !list.isError &&
    jobs.length === 0 &&
    !list.hasNextPage
  )
    return null;
  return <RecoverySectionContent list={list} jobs={jobs} retry={retry} embedded={embedded} />;
}

interface RecoverySectionContentProps {
  readonly list: ReturnType<typeof usePdfRecoveryList>["query"];
  readonly jobs: readonly PdfRecoveryJob[];
  readonly retry: PdfRecoveryRetry;
  readonly embedded: boolean;
}

function RecoverySectionContent({ list, jobs, retry, embedded }: RecoverySectionContentProps) {
  const t = useTranslations("site");
  const loadMore = () => {
    // Keeps a post-retry refetch alive so stale first pages are not kept.
    void list.fetchNextPage({ cancelRefetch: false });
  };

  return (
    <section
      aria-label={t("pdf.recoveryAria")}
      className="space-y-4"
      data-testid="pdf-recovery-section"
    >
      <RecoveryHeading
        loaded={list.data ? jobs.length : undefined}
        partial={list.hasNextPage}
        embedded={embedded}
      />
      <LoadProblem query={list} title={t("pdf.loadFailed")} />
      {!embedded || jobs.length > 0 || list.isLoading ? (
        <PdfRecoveryBody list={list} jobs={jobs} retry={retry} />
      ) : null}
      {list.hasNextPage && (
        <LoadMoreButton onClick={loadMore} isFetching={list.isFetchingNextPage} />
      )}
      {embedded ? null : <RecoveryFooter />}
    </section>
  );
}
