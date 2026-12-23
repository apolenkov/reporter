"use client";
import type { UseMutationResult } from "@tanstack/react-query";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TRPCClientErrorLike } from "@trpc/client";
import type { TRPC_ERROR_CODE_NUMBER } from "@trpc/server";
import type { StageAssignment } from "@weeklyreport/shared";
import { useMemo } from "react";
import { toast } from "sonner";

import type {
  StageAssignmentSaveInput,
  StageRow,
} from "../../../../../../api/src/modules/admin/admin-reopen-request-lifecycle/admin-shared-types";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatClientErrorMessage } from "../../../../shared/lib/errors/client-error-reporting";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import type { AdminUserView } from "../admin-types/admin-types";
import { useRecordChangedRefusal } from "../mutation-reasons/use-record-changed-refusal";

// Both writes move the same (projectId, stageId) slot, so both refresh the
// assignment list and the per-product coverage counts.
export function useStageAssignmentMutations(): {
  saveMut: UseMutationResult<
    StageAssignment,
    TRPCClientErrorLike<{
      input: StageAssignmentSaveInput;
      output: StageAssignment;
      transformer: true;
      errorShape: { data: { requestId: string }; message: string; code: TRPC_ERROR_CODE_NUMBER };
      featureFlags: { keyPrefix: false };
    }>,
    StageAssignmentSaveInput,
    undefined
  >;
  deleteMut: UseMutationResult<
    { success: true },
    TRPCClientErrorLike<{
      input: { id: string; expectedUserId?: string | undefined };
      output: { success: true };
      transformer: true;
      errorShape: { data: { requestId: string }; message: string; code: TRPC_ERROR_CODE_NUMBER };
      featureFlags: { keyPrefix: false };
    }>,
    { id: string; expectedUserId?: string | undefined },
    undefined
  >;
} {
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();

  // Returned from onSuccess so the slots stay disabled until the list is fresh:
  // a pick made over the old one would be refused as somebody else's change.
  function invalidateAssignments() {
    return Promise.all([
      qc.invalidateQueries(trpc.admin.listStageAssignments.pathFilter()),
      qc.invalidateQueries(trpc.admin.listStageAssignmentCounts.pathFilter()),
    ]).catch(() => undefined);
  }
  const refusal = useRecordChangedRefusal(invalidateAssignments);

  const saveMut = useMutation(
    trpc.admin.saveStageAssignment.mutationOptions({
      onSuccess: () => {
        toast.success(t("products.stages.toastSaved"));
        return invalidateAssignments();
      },
      onError: refusal((err) => {
        toast.error(formatClientErrorMessage(t("mutationErrors.saveStageAssignment"), err, locale));
      }),
    }),
  );

  const deleteMut = useMutation(
    trpc.admin.deleteStageAssignment.mutationOptions({
      onSuccess: () => {
        toast.success(t("products.stages.toastRemoved"));
        return invalidateAssignments();
      },
      onError: refusal((err) => {
        toast.error(
          formatClientErrorMessage(t("mutationErrors.deleteStageAssignment"), err, locale),
        );
      }),
    }),
  );

  return { saveMut, deleteMut };
}

// The full stage catalogue (not only existing rows) so head sees coverage gaps;
// the lead dropdown is scoped to the product's owning group.
export function useStageAssignmentData(
  projectId: string,
  leads: readonly AdminUserView[],
): {
  stages: StageRow[];
  assignments: StageAssignment[];
  filteredLeads: AdminUserView[];
  isLoading: boolean;
  isError: boolean;
  stale: { readonly updatedAt: number; readonly retrying: boolean } | null;
  refetch: () => void;
} {
  const trpc = useTRPC();

  const stagesQuery = useQuery(trpc.admin.listStages.queryOptions());
  const assignmentsQuery = useQuery(trpc.admin.listStageAssignments.queryOptions({ projectId }));
  // GroupProduct is unique by productId, so this returns at most one owner.
  const productGroupsQuery = useQuery(
    trpc.admin.listProductGroups.queryOptions({ productId: projectId }),
  );

  const filteredLeads = useMemo(() => {
    const groups = productGroupsQuery.data ?? [];
    // Unknown ownership must not widen the picker to every lead: while the
    // group read has no data, or when the product has no owning group, no
    // lead is a provable assignee, so fail closed with an empty list.
    if (productGroupsQuery.data === undefined) return [];
    if (groups.length === 0) return [];
    const groupIds = new Set(groups.map((g) => g.id));
    return leads.filter((lead) => lead.groupId !== null && groupIds.has(lead.groupId));
  }, [leads, productGroupsQuery.data]);

  const failedQueries = [stagesQuery, assignmentsQuery, productGroupsQuery].filter(
    (query) => query.isError,
  );
  const staleQueries = failedQueries.filter((query) => query.data !== undefined);

  return {
    stages: stagesQuery.data ?? [],
    assignments: assignmentsQuery.data ?? [],
    filteredLeads,
    isLoading: stagesQuery.isLoading || assignmentsQuery.isLoading || productGroupsQuery.isLoading,
    isError: failedQueries.some((query) => query.data === undefined),
    stale:
      staleQueries.length === 0
        ? null
        : {
            updatedAt: Math.min(...staleQueries.map((query) => query.dataUpdatedAt)),
            retrying: staleQueries.some((query) => query.isFetching),
          },
    refetch: () => {
      void Promise.all([
        stagesQuery.refetch(),
        assignmentsQuery.refetch(),
        productGroupsQuery.refetch(),
      ]).catch(() => undefined);
    },
  };
}
