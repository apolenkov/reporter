"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { type JSX, useContext } from "react";
import { toast } from "sonner";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useQueryErrorHandler } from "../../../../shared/hooks/query/use-query-error-handler";
import { isHeadLike } from "../../../../shared/lib/auth/role-predicates";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import { publishOmissionNote } from "../../../../shared/lib/format/record-omission-text";
import { invalidatePeriodLifecycle } from "../../../../shared/lib/query/cache-keys";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { mapWeeklyReport } from "../../../report-sections";
import { PublishLockButton } from "../periods-tab/publish-lock-button";

interface HeadPublishLockActionProps {
  readonly reportId: string;
}

function PublishStatusLoadError({
  isRetrying,
  onRetry,
}: {
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}) {
  const t = useTranslations("leadPeriod");
  return (
    <button
      type="button"
      aria-label={t("fillFrom.retryLoadPublish")}
      className="btn-press inline-flex h-[var(--toolbar-control-h)] items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--color-destructive)] bg-transparent px-4 py-1.5 text-sm font-semibold text-[var(--color-destructive)] hover:bg-[var(--color-surface-hover)] disabled:cursor-wait disabled:opacity-60"
      disabled={isRetrying}
      onClick={onRetry}
      title={t("fillFrom.publishLoadFailed")}
    >
      <RefreshCw aria-hidden="true" className="h-4 w-4" />
      {isRetrying ? t("fillFrom.retrying") : t("fillFrom.retryPublish")}
    </button>
  );
}

// Publish and reopen flip the same period state, so both have to refresh the
// dashboard, the lead form and lead history together — only the copy differs.
function periodMutationCallbacks(
  qc: ReturnType<typeof useQueryClient>,
  trpc: ReturnType<typeof useTRPC>,
  messages: { readonly success: string; readonly failure: string },
) {
  return {
    onSuccess: () => {
      invalidatePeriodLifecycle(qc, trpc);
      toast.success(messages.success);
    },
    onError: (err: unknown) => {
      toast.error(mutationErrorMessage(err, messages.failure));
    },
  };
}

function useWeeklyReportForPublish(reportId: string) {
  const trpc = useTRPC();
  const query = useQuery({
    ...trpc.weeklyReport.get.queryOptions({ reportId }),
    retryOnMount: false,
  });
  useQueryErrorHandler(query, {
    component: "HeadPublishLockAction",
    context: { reportId },
    event: "period.publish_controls.load_failed",
    procedure: "weeklyReport.get",
  });
  return query;
}

export function HeadPublishLockAction({
  reportId,
}: HeadPublishLockActionProps): JSX.Element | null {
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  const sessionState = useContext(SessionContext);
  const currentRole = sessionState?.user?.role ?? null;
  const canMutatePeriod = isHeadLike(currentRole);

  const weeklyQ = useWeeklyReportForPublish(reportId);

  const publishMut = useMutation(
    trpc.period.publish.mutationOptions(
      periodMutationCallbacks(qc, trpc, {
        success: t("errors.periodPublishedLocked"),
        failure: t("errors.publishFailed"),
      }),
    ),
  );

  const reopenMut = useMutation(
    trpc.period.reopen.mutationOptions(
      periodMutationCallbacks(qc, trpc, {
        success: t("errors.periodReopened"),
        failure: t("errors.reopenFailedPeriod"),
      }),
    ),
  );

  if (!canMutatePeriod) return null;
  if (weeklyQ.isError) {
    return (
      <PublishStatusLoadError
        isRetrying={weeklyQ.isFetching}
        onRetry={() => {
          void weeklyQ.refetch().catch(() => undefined);
        }}
      />
    );
  }
  if (!weeklyQ.data || weeklyQ.data.status === "no-period") return null;

  const view = mapWeeklyReport(weeklyQ.data, locale);
  const submitted = view.submissionCount;
  const total = view.totalLeads;
  const pendingCount = Math.max(0, total - submitted);
  const canPublishReport = submitted > 0;

  return (
    <PublishLockButton
      pendingCount={pendingCount}
      totalLeads={total}
      periodStatus={view.period.periodStatus}
      onPublish={(onSuccess) =>
        publishMut.mutate({ reportId: view.period.reportId }, { onSuccess })
      }
      onReopen={(onSuccess) => reopenMut.mutate({ reportId: view.period.reportId }, { onSuccess })}
      isPending={publishMut.isPending || reopenMut.isPending}
      canPublish={canPublishReport}
      omittedRecordsNote={publishOmissionNote(weeklyQ.data.publicationOmissions, locale)}
    />
  );
}
