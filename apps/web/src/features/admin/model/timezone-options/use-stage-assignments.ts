"use client";
import type { UseMutationResult } from "@tanstack/react-query";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TRPCClientErrorLike } from "@trpc/client";
import type { TRPC_ERROR_CODE_NUMBER } from "@trpc/server";
import type { StageAssignment } from "@weeklyreport/shared";
import { useMemo } from "react";
import { toast } from "sonner";

import type { StageRow } from "../../../../../../api/src/modules/admin/admin-reopen-request-lifecycle/admin-shared-types";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatClientErrorMessage } from "../../../../shared/lib/errors/client-error-reporting";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import type { AdminUserView } from "../admin-types/admin-types";

// Both writes move the same (projectId, stageId) slot, so both refresh the
// assignment list and the per-product coverage counts.
export function useStageAssignmentMutations(): {
  saveMut: UseMutationResult<
    StageAssignment,
    TRPCClientErrorLike<{
      input: { userId: string; stageId: string; projectId: string };
      output: StageAssignment;
      transformer: true;
      errorShape: { data: { requestId: string }; message: string; code: TRPC_ERROR_CODE_NUMBER };
      featureFlags: { keyPrefix: false };
    }>,
    { userId: string; stageId: string; projectId: string },
    undefined
  >;
  deleteMut: UseMutationResult<
    { success: true },
    TRPCClientErrorLike<{
      input: { id: string };
      output: { success: true };
      transformer: true;
      errorShape: { data: { requestId: string }; message: string; code: TRPC_ERROR_CODE_NUMBER };
      featureFlags: { keyPrefix: false };
    }>,
    { id: string },
    undefined
  >;
} {
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();

  function invalidateAssignments() {
    void qc.invalidateQueries(trpc.admin.listStageAssignments.pathFilter()).catch(() => undefined);
    void qc
      .invalidateQueries(trpc.admin.listStageAssignmentCounts.pathFilter())
      .catch(() => undefined);
  }

  const saveMut = useMutation(
    trpc.admin.saveStageAssignment.mutationOptions({
      onSuccess: () => {
        invalidateAssignments();
        toast.success(t("products.stages.toastSaved"));
      },
      onError: (err) => {
        toast.error(formatClientErrorMessage(t("mutationErrors.saveStageAssignment"), err, locale));
      },
    }),
  );

  const deleteMut = useMutation(
    trpc.admin.deleteStageAssignment.mutationOptions({
      onSuccess: () => {
        invalidateAssignments();
        toast.success(t("products.stages.toastRemoved"));
      },
      onError: (err) => {
        toast.error(
          formatClientErrorMessage(t("mutationErrors.deleteStageAssignment"), err, locale),
        );
      },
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
    // group query is unsettled, or when the product has no owning group, no
    // lead is a provable assignee, so fail closed with an empty list.
    if (productGroupsQuery.isLoading || productGroupsQuery.isError) return [];
    if (groups.length === 0) return [];
    const groupIds = new Set(groups.map((g) => g.id));
    return leads.filter((lead) => lead.groupId !== null && groupIds.has(lead.groupId));
  }, [leads, productGroupsQuery.data, productGroupsQuery.isLoading, productGroupsQuery.isError]);

  return {
    stages: stagesQuery.data ?? [],
    assignments: assignmentsQuery.data ?? [],
    filteredLeads,
    isLoading: stagesQuery.isLoading || assignmentsQuery.isLoading || productGroupsQuery.isLoading,
    isError: stagesQuery.isError || assignmentsQuery.isError || productGroupsQuery.isError,
  };
}
