import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { toastMutationError } from "../../../../shared/lib/errors/mutation-error-message";
import { invalidatePeriodLifecycle } from "../../../../shared/lib/query/cache-keys";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { usePeriodReportMutations } from "../../../period/client";

export interface WeeklyReportMutations {
  readonly publish: (reportId: string, onSuccess: () => void) => void;
  readonly reopen: (reportId: string, onSuccess: () => void) => void;
  readonly archive: (reportId: string) => void;
  readonly restore: (reportId: string) => void;
  readonly isPublishOrReopenPending: boolean;
  readonly isArchivePending: boolean;
  readonly isRestorePending: boolean;
}

// Archive and its inverse belong to the page adapter: they move a report
// between the live dashboard and the archive list.
function useArchiveMutations() {
  const t = useTranslations("headReports");
  const trpc = useTRPC();
  const qc = useQueryClient();

  const onArchivalSuccess = (message: string) => () => {
    invalidatePeriodLifecycle(qc, trpc);
    toast.success(message);
  };

  return {
    archiveMut: useMutation(
      trpc.archive.archiveReport.mutationOptions({
        onSuccess: onArchivalSuccess(t("shell.archivedToast")),
        onError: toastMutationError(t("shell.archiveFailedToast")),
      }),
    ),
    restoreMut: useMutation(
      trpc.archive.unarchiveReport.mutationOptions({
        onSuccess: onArchivalSuccess(t("shell.restoredToast")),
        onError: toastMutationError(t("shell.restoreFailedToast")),
      }),
    ),
  };
}

// Compose page archive actions with the period-owned publish/reopen seam.
export function useWeeklyReportMutations(): WeeklyReportMutations {
  const periodMutations = usePeriodReportMutations();
  const { archiveMut, restoreMut } = useArchiveMutations();

  return {
    publish: periodMutations.publish,
    reopen: periodMutations.reopen,
    archive: (reportId) => archiveMut.mutate({ reportId }),
    restore: (reportId) => restoreMut.mutate({ reportId }),
    isPublishOrReopenPending: periodMutations.isPublishOrReopenPending,
    isArchivePending: archiveMut.isPending,
    isRestorePending: restoreMut.isPending,
  };
}
