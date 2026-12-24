import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { mutationFailure } from "../../../../shared/lib/errors/mutation-error-message";
import { invalidatePeriodLifecycle } from "../../../../shared/lib/query/cache-keys";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";

interface PeriodReportMutations {
  readonly publish: (reportId: string, onSuccess: () => void) => void;
  readonly reopen: (reportId: string, onSuccess: () => void) => void;
  readonly isPublishOrReopenPending: boolean;
  // Reason of the last refused publish or reopen; the open dialog shows it.
  readonly failure: string | undefined;
  readonly clearFailure: () => void;
}

function useLifecycleMutations() {
  const t = useTranslations("leadPeriod");
  const trpc = useTRPC();
  const qc = useQueryClient();

  const publishMut = useMutation(
    trpc.period.publish.mutationOptions({
      onSuccess: () => {
        invalidatePeriodLifecycle(qc, trpc);
        toast.success(t("errors.periodPublishedLocked"));
      },
    }),
  );

  const reopenMut = useMutation(
    trpc.period.reopen.mutationOptions({
      onSuccess: () => {
        invalidatePeriodLifecycle(qc, trpc);
        toast.success(t("errors.periodReopened"));
      },
    }),
  );

  return { t, publishMut, reopenMut };
}

// Shared publish/reopen actions used by period controls and report pages. A
// failure is state rather than a toast, because the confirmation stays open.
export function usePeriodReportMutations(): PeriodReportMutations {
  const { t, publishMut, reopenMut } = useLifecycleMutations();

  return {
    publish: (reportId, onSuccess) => {
      publishMut.mutate({ reportId }, { onSuccess });
    },
    reopen: (reportId, onSuccess) => {
      reopenMut.mutate({ reportId }, { onSuccess });
    },
    isPublishOrReopenPending: publishMut.isPending || reopenMut.isPending,
    failure:
      mutationFailure(publishMut.error, t("errors.publishFailed")) ??
      mutationFailure(reopenMut.error, t("errors.reopenFailedPeriod")),
    clearFailure: () => {
      publishMut.reset();
      reopenMut.reset();
    },
  };
}
