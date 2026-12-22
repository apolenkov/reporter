"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { PdfRecoveryJob } from "@weeklyreport/shared";
import Link from "next/link";
import { type JSX, useMemo, useState } from "react";
import { toast } from "sonner";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { useQueryErrorHandler } from "../../../shared/hooks/query/use-query-error-handler";
import { formatDateTime } from "../../../shared/lib/format/format-date";
import { useTRPC } from "../../../shared/lib/trpc/trpc-context";
import { TabHeader } from "../../../shared/ui/tabs/tab-header";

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

// The id in flight marks which row shows the spinner; the settle path always
// re-lists so idempotent retries cannot leave a stale row on screen.
function useRetryPdfRecovery() {
  const t = useTranslations("site");
  const trpc = useTRPC();
  const qc = useQueryClient();
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const retryMut = useMutation(
    trpc.admin.jobs.retryPdfRecovery.mutationOptions({
      onSuccess: (result) => {
        if (result.outcome === "retried") {
          toast.success(t("pdf.toastRetried", { jobId: result.jobId }));
        } else if (result.outcome === "already-advanced") {
          toast.info(t("pdf.toastAlreadyAdvanced", { jobId: result.jobId }));
        } else {
          toast.info(t("pdf.toastNotEligible", { jobId: result.jobId }));
        }
      },
      onError: (err) => {
        toast.error(t("pdf.toastRetryFailed", { message: err.message }));
      },
      onSettled: () => {
        setRetryingId(null);
        void qc
          .invalidateQueries(trpc.admin.jobs.listPdfRecovery.pathFilter())
          .catch(() => undefined);
      },
    }),
  );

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
      <div className="min-w-[37rem] space-y-4 px-4 py-3">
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

function PdfRecoveryErrorState({ message }: { readonly message: string }) {
  const t = useTranslations("site");
  return (
    <div
      role="alert"
      data-testid="pdf-recovery-error"
      className="rounded-[var(--radius)] border border-[var(--color-destructive)] bg-[var(--color-status-blocked-bg)] p-4 text-sm text-[var(--color-destructive)]"
    >
      {t("pdf.loadFailed", { message })}
    </div>
  );
}

function PdfRecoveryEmptyState() {
  const t = useTranslations("site");
  return (
    <div
      data-testid="pdf-recovery-empty"
      className="rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface-empty)] p-8 text-center text-sm text-[var(--color-muted-foreground)]"
    >
      {t("pdf.empty")}
    </div>
  );
}

const HEAD_CELL_CLASSNAME = "px-4 py-3 font-semibold text-[var(--color-foreground)]";

function PdfRecoveryTable({
  jobs,
  retryingId,
  retryPending,
  onRetry,
}: {
  readonly jobs: readonly PdfRecoveryJob[];
  readonly retryingId: string | null;
  readonly retryPending: boolean;
  readonly onRetry: (job: PdfRecoveryJob) => void;
}) {
  const t = useTranslations("site");
  const tCommon = useTranslations("common");
  const locale = useAppLocale();
  // Both durable terminal states are listed: failed (whose queue job may still
  // be retained or already pruned) and quarantined recovery_required rows.
  const statusLabels: Record<PdfRecoveryJob["status"], string> = {
    failed: t("pdf.statusFailed"),
    recovery_required: t("pdf.statusRecoveryRequired"),
  };

  return (
    <div className="overflow-x-auto rounded-[var(--radius)] border border-[var(--color-border)] shadow-[var(--shadow-card-resting)]">
      <table className="w-full text-left text-sm" data-testid="pdf-recovery-table">
        <thead>
          <tr className="border-b border-[var(--color-border)] bg-[var(--color-background)]">
            <th className={HEAD_CELL_CLASSNAME}>{t("pdf.columns.job")}</th>
            <th className={HEAD_CELL_CLASSNAME}>{t("pdf.columns.report")}</th>
            <th className={HEAD_CELL_CLASSNAME}>{t("pdf.columns.status")}</th>
            <th className={HEAD_CELL_CLASSNAME}>{t("pdf.columns.generation")}</th>
            <th className={HEAD_CELL_CLASSNAME}>{t("pdf.columns.requestedBy")}</th>
            <th className={HEAD_CELL_CLASSNAME}>{t("pdf.columns.created")}</th>
            <th className={`${HEAD_CELL_CLASSNAME} text-right`}>{t("pdf.columns.actions")}</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((job) => (
            <tr
              key={job.jobId}
              className="border-b border-[var(--color-border)] last:border-0 hover:bg-[var(--color-surface-hover)]"
              data-testid={`pdf-recovery-row-${job.jobId}`}
            >
              <td className="px-4 py-3 font-mono text-xs text-[var(--color-foreground)]">
                {job.jobId}
              </td>
              <td className="px-4 py-3 font-mono text-xs text-[var(--color-foreground)]">
                {job.reportId}
              </td>
              <td className="px-4 py-3 text-[var(--color-muted-foreground)]">
                {statusLabels[job.status]}
              </td>
              <td className="px-4 py-3 text-[var(--color-muted-foreground)]">{job.generation}</td>
              <td className="px-4 py-3 font-mono text-xs text-[var(--color-muted-foreground)]">
                {job.requestedBy}
              </td>
              <td className="px-4 py-3 text-[var(--color-muted-foreground)]">
                {formatDateTime(job.createdAt, locale)}
              </td>
              <td className="px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => onRetry(job)}
                  disabled={retryPending}
                  className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--color-brand-accent)] bg-transparent px-4 py-1.5 text-compact font-semibold text-[var(--color-brand-accent)] transition-colors hover:bg-[var(--color-success)] disabled:cursor-not-allowed disabled:opacity-50"
                  aria-label={t("pdf.retryAria", { jobId: job.jobId })}
                >
                  {retryingId === job.jobId && retryPending
                    ? t("pdf.retrying")
                    : tCommon("actions.retry")}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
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
      <button
        type="button"
        onClick={onClick}
        disabled={isFetching}
        className="min-h-[var(--touch-target-min)] rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-background)] px-4 py-2 text-sm text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:opacity-50"
      >
        {isFetching ? t("pdf.loading") : t("pdf.loadMore")}
      </button>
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
  readonly retry: ReturnType<typeof useRetryPdfRecovery>;
}): JSX.Element {
  if (list.isLoading) return <PdfRecoveryLoadingState />;
  if (list.isError && !list.data) {
    return <PdfRecoveryErrorState message={list.error.message} />;
  }
  if (jobs.length === 0) return <PdfRecoveryEmptyState />;
  return (
    <PdfRecoveryTable
      jobs={jobs}
      retryingId={retry.retryingId}
      retryPending={retry.isPending}
      onRetry={retry.retry}
    />
  );
}

export function PdfRecoverySection(): JSX.Element {
  const t = useTranslations("site");
  const { query: list, jobs } = usePdfRecoveryList();
  const retry = useRetryPdfRecovery();
  // No total until the last page: a partial count would understate the set.
  const count = list.hasNextPage ? t("pdf.loadedMore", { count: jobs.length }) : jobs.length;

  return (
    <section
      aria-label={t("pdf.recoveryAria")}
      className="space-y-4"
      data-testid="pdf-recovery-section"
    >
      <TabHeader
        title={t("pdf.failedTitle")}
        description={t("pdf.failedDescription")}
        count={list.data ? count : undefined}
        testId="failed-exports-tab-header"
      />
      <PdfRecoveryBody list={list} jobs={jobs} retry={retry} />
      {list.isError && list.data !== undefined && (
        <p role="alert" className="text-sm text-[var(--color-destructive)]">
          {t("pdf.refreshFailed", { message: list.error.message })}
        </p>
      )}
      {list.hasNextPage && (
        <LoadMoreButton
          onClick={() => {
            // Keeps a post-retry refetch alive so stale first pages are not kept.
            void list.fetchNextPage({ cancelRefetch: false });
          }}
          isFetching={list.isFetchingNextPage}
        />
      )}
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
    </section>
  );
}
