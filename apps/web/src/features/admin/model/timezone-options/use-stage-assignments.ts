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

type Trpc = ReturnType<typeof useTRPC>;

type SaveAssignmentMut = UseMutationResult<
  StageAssignment,
  TRPCClientErrorLike<{
    input: StageAssignmentSaveInput;
    output: StageAssignment;
    transformer: true;
    errorShape: { data: { requestId: string }; message: string; code: TRPC_ERROR_CODE_NUMBER };
    featureFlags: { keyPrefix: false };
  }>,
  StageAssignmentSaveInput
>;

type DeleteAssignmentMut = UseMutationResult<
  { success: true },
  TRPCClientErrorLike<{
    input: { id: string; expectedUserId?: string | undefined };
    output: { success: true };
    transformer: true;
    errorShape: { data: { requestId: string }; message: string; code: TRPC_ERROR_CODE_NUMBER };
    featureFlags: { keyPrefix: false };
  }>,
  { id: string; expectedUserId?: string | undefined }
>;

interface StageAssignmentMutations {
  saveMut: SaveAssignmentMut;
  deleteMut: DeleteAssignmentMut;
}

/** Texts and refusal handling shared by both assignment writes. */
interface AssignmentWriteUi {
  t: ReturnType<typeof useTranslations<"adminCore">>;
  locale: ReturnType<typeof useAppLocale>;
  refusal: ReturnType<typeof useRecordChangedRefusal>;
  invalidate: () => Promise<unknown>;
  stored: ((stageId: string) => void) | undefined;
}

function saveStageAssignmentOptions(trpc: Trpc, ui: AssignmentWriteUi) {
  return trpc.admin.saveStageAssignment.mutationOptions({
    onSuccess: async (_result, input) => {
      toast.success(ui.t("products.stages.toastSaved"));
      await ui.invalidate();
      ui.stored?.(input.stageId);
    },
    onError: ui.refusal((err) => {
      toast.error(
        formatClientErrorMessage(ui.t("mutationErrors.saveStageAssignment"), err, ui.locale),
      );
    }),
  });
}

function deleteStageAssignmentOptions(trpc: Trpc, ui: AssignmentWriteUi) {
  return trpc.admin.deleteStageAssignment.mutationOptions({
    onSuccess: () => {
      toast.success(ui.t("products.stages.toastRemoved"));
      return ui.invalidate();
    },
    onError: ui.refusal((err) => {
      toast.error(
        formatClientErrorMessage(ui.t("mutationErrors.deleteStageAssignment"), err, ui.locale),
      );
    }),
  });
}

// Both writes move the same (projectId, stageId) slot, so both refresh the
// assignment list and the per-product coverage counts.
export function useStageAssignmentMutations(
  stored?: (stageId: string) => void,
): StageAssignmentMutations {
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
  const ui = { t, locale, refusal, invalidate: invalidateAssignments, stored };
  const saveMut = useMutation(saveStageAssignmentOptions(trpc, ui));
  const deleteMut = useMutation(deleteStageAssignmentOptions(trpc, ui));
  return { saveMut, deleteMut };
}

interface StageAssignmentData {
  stages: StageRow[];
  assignments: StageAssignment[];
  filteredLeads: AdminUserView[];
  isLoading: boolean;
  isError: boolean;
  stale: { readonly updatedAt: number; readonly retrying: boolean } | null;
  refetch: () => void;
}

// The lead dropdown is scoped to the product's owning group.
function useGroupScopedLeads(
  leads: readonly AdminUserView[],
  groups: readonly { id: string }[] | undefined,
): AdminUserView[] {
  return useMemo(() => {
    // Unknown ownership must not widen the picker to every lead: while the
    // group read has no data, or when the product has no owning group, no
    // lead is a provable assignee, so fail closed with an empty list.
    if (groups === undefined) return [];
    if (groups.length === 0) return [];
    const groupIds = new Set(groups.map((g) => g.id));
    return leads.filter((lead) => lead.groupId !== null && groupIds.has(lead.groupId));
  }, [leads, groups]);
}

/** A failed query still holding its last data, enough to mark it stale. */
interface SettledQuery {
  readonly isError: boolean;
  readonly data: unknown;
  readonly dataUpdatedAt: number;
  readonly isFetching: boolean;
}

/** Failed queries that still hold data: show them with the oldest data time. */
function staleSummary(failed: readonly SettledQuery[]): StageAssignmentData["stale"] {
  const withData = failed.filter((query) => query.data !== undefined);
  if (withData.length === 0) return null;
  return {
    updatedAt: Math.min(...withData.map((query) => query.dataUpdatedAt)),
    retrying: withData.some((query) => query.isFetching),
  };
}

function refetchQueries(queries: readonly { refetch: () => Promise<unknown> }[]): void {
  void Promise.all(queries.map((query) => query.refetch())).catch(() => undefined);
}

// The full stage catalogue (not only existing rows) so head sees coverage gaps.
export function useStageAssignmentData(
  projectId: string,
  leads: readonly AdminUserView[],
): StageAssignmentData {
  const trpc = useTRPC();

  const stagesQuery = useQuery(trpc.admin.listStages.queryOptions());
  const assignmentsQuery = useQuery(trpc.admin.listStageAssignments.queryOptions({ projectId }));
  // GroupProduct is unique by productId, so this returns at most one owner.
  const productGroupsQuery = useQuery(
    trpc.admin.listProductGroups.queryOptions({ productId: projectId }),
  );

  const filteredLeads = useGroupScopedLeads(leads, productGroupsQuery.data);
  const failedQueries = [stagesQuery, assignmentsQuery, productGroupsQuery].filter(
    (query) => query.isError,
  );

  return {
    stages: stagesQuery.data ?? [],
    assignments: assignmentsQuery.data ?? [],
    filteredLeads,
    isLoading: stagesQuery.isLoading || assignmentsQuery.isLoading || productGroupsQuery.isLoading,
    isError: failedQueries.some((query) => query.data === undefined),
    stale: staleSummary(failedQueries),
    refetch: () => {
      refetchQueries([stagesQuery, assignmentsQuery, productGroupsQuery]);
    },
  };
}
