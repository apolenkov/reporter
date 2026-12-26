"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { PdfRecoveryJob, PdfRecoveryRetryResult } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import { Table, TableHead, TableHeader, TableRow } from "@weeklyreport/ui/components/ui/data/table";
import Link from "next/link";
import { type JSX, useMemo, useState } from "react";
import { toast } from "sonner";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { useQueryErrorHandler } from "../../../shared/hooks/query/use-query-error-handler";
import { formatClientErrorMessage } from "../../../shared/lib/errors/client-error-reporting";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { LoadProblem } from "../../../shared/ui/feedback/stale-data/load-problem";
import { TabHeader } from "../../../shared/ui/tabs/tab-header";
import { PdfRecoveryRow, periodLabel } from "./pdf-recovery-row";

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

interface RetryReport {
  readonly period: string;
  readonly t: AppTranslator<"site">;
}

function reportRetryOutcome(
  outcome: PdfRecoveryRetryResult["outcome"],
  { period, t }: RetryReport,
): void {
  if (outcome === "retried") {
    toast.success(t("pdf.toastRetried", { period }));
  } else if (outcome === "already-advanced") {
    toast.info(t("pdf.toastAlreadyAdvanced", { period }));
  } else {
    toast.info(t("pdf.toastNotEligible", { period }));
  }
}

function useRetryMutation(jobs: readonly PdfRecoveryJob[], onSettled: () => void) {
  const t = useTranslations("site");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  return useMutation(
    trpc.admin.jobs.retryPdfRecovery.mutationOptions({
      // Named before the request: the row may have left the list by the answer.
      onMutate: ({ jobId }) => ({
        period: jobs.flatMap((job) => (job.jobId === jobId ? periodLabel(job, locale) : [])).join(),
      }),
      // TanStack onSuccess receives the variables before the context; the variables are unused here.
      onSuccess: (result, _input, { period }) => {
        reportRetryOutcome(result.outcome, { period, t });
      },
      onError: (err) => {
        toast.error(formatClientErrorMessage(t("pdf.toastRetryFailed"), err, locale));
      },
      onSettled: () => {
        onSettled();
        void qc
          .invalidateQueries(trpc.admin.jobs.listPdfRecovery.pathFilter())
          .catch(() => undefined);
      },
    }),
  );
}

interface PdfRecoveryRetry {
  readonly retryingId: string | null;
  readonly isPending: boolean;
  readonly retry: (job: PdfRecoveryJob) => void;
}

// The id in flight marks which row shows the spinner; the settle path always
// re-lists so idempotent retries cannot leave a stale row on screen.
function useRetryPdfRecovery(jobs: readonly PdfRecoveryJob[]): PdfRecoveryRetry {
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const retryMut = useRetryMutation(jobs, () => {
    setRetryingId(null);
  });
  return {
    retryingId,
    isPending: retryMut.isPending,
    retry: (job: PdfRecoveryJob) => {
      setRetryingId(job.jobId);
      retryMut.mutate({
        jobId: job.jobId,
        expectedGeneration: job.generation,
      });
    },
  };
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
}: {
  readonly loaded: number | undefined;
  readonly partial: boolean;
}) {
  const t = useTranslations("site");
  // No total until the last page: a partial count would understate the set.
  const count = partial && loaded !== undefined ? t("pdf.loadedMore", { count: loaded }) : loaded;
  return (
    <TabHeader
      title={t("pdf.failedTitle")}
      description={t("pdf.failedDescription")}
      count={count}
      testId="failed-exports-tab-header"
    />
  );
}

export function PdfRecoverySection(): JSX.Element {
  const t = useTranslations("site");
  const { query: list, jobs } = usePdfRecoveryList();
  const retry = useRetryPdfRecovery(jobs);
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
      <RecoveryHeading loaded={list.data ? jobs.length : undefined} partial={list.hasNextPage} />
      <LoadProblem query={list} title={t("pdf.loadFailed")} />
      <PdfRecoveryBody list={list} jobs={jobs} retry={retry} />
      {list.hasNextPage && (
        <LoadMoreButton onClick={loadMore} isFetching={list.isFetchingNextPage} />
      )}
      <RecoveryFooter />
    </section>
  );
}
