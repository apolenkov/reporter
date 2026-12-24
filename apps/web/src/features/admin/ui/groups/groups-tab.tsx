"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import { type JSX, useMemo, useRef } from "react";
import { toast } from "sonner";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatClientErrorMessage } from "../../../../shared/lib/errors/client-error-reporting";
import { mutationFailure } from "../../../../shared/lib/errors/mutation-error-message";
import { useUrlFilters } from "../../../../shared/lib/navigation/use-url-filters";
import { invalidateAdmin } from "../../../../shared/lib/query/cache-keys";
import { isRecordChangedError } from "../../../../shared/lib/trpc/trpc";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { SetupEmptyState } from "../../../../shared/ui/feedback/admin-states/setup-empty-state";
import { expectedUpdatedAtField } from "../../model/admin-form-inputs";
import type {
  AdminGroupView,
  AdminProductView,
  AdminUserView,
} from "../../model/admin-types/admin-types";
import { useRecordChangedRefusal } from "../../model/mutation-reasons/use-record-changed-refusal";
import { useFreshAdminRecord } from "../entity-dialog/use-fresh-admin-record";
import { GroupEditDialog } from "./group-edit-dialog";
import { type ArchiveFilterValue, GroupsTabHeader } from "./groups-tab-header";
import { GroupsTable } from "./groups-table";
import { type GroupDialogState, useGroupDialogState } from "./use-group-dialog-state";
import { useGroupSave } from "./use-group-save";

interface GroupsTabProps {
  readonly groups: AdminGroupView[];
  readonly users: AdminUserView[];
  // Product roster for the «Products attached» section inside the edit
  // dialog. Required: a missing roster must fail the build, never render as
  // a valid-looking "no products" state.
  readonly products: AdminProductView[];
}

// only head/admin users may lead a group. Filter the candidate
// dropdown so leads/viewers can't be picked.
function useGroupLeadCandidates(users: AdminUserView[]) {
  const headCandidates = useMemo(
    () => users.filter((u) => u.role === "head" || u.role === "admin"),
    [users],
  );
  const headById = useMemo(() => new Map(headCandidates.map((u) => [u.id, u])), [headCandidates]);
  return { headCandidates, headById };
}

const ARCHIVE_FILTER_VALUES: readonly ArchiveFilterValue[] = ["active", "archived", "all"];

function archiveFilterFrom(value: string): ArchiveFilterValue {
  return ARCHIVE_FILTER_VALUES.find((candidate) => candidate === value) ?? "active";
}

function useGroupFilters(groups: AdminGroupView[]) {
  const url = useUrlFilters([
    { name: "search", param: "groupsSearch", fallback: "" },
    {
      name: "archive",
      param: "groupsArchive",
      fallback: "active",
      allowedValues: ARCHIVE_FILTER_VALUES,
    },
  ]);
  const search = url.values.search;
  const archiveFilter = archiveFilterFrom(url.values.archive);

  const filteredGroups = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return groups.filter((group) => {
      if (archiveFilter === "active" && group.archived) return false;
      if (archiveFilter === "archived" && !group.archived) return false;
      if (!needle) return true;
      return [group.name, group.description ?? ""].join(" ").toLowerCase().includes(needle);
    });
  }, [groups, search, archiveFilter]);

  return {
    search,
    setSearch: (next: string) => url.setFilter("search", next),
    archiveFilter,
    setArchiveFilter: (next: ArchiveFilterValue) => url.setFilter("archive", next),
    filteredGroups,
  };
}

function useGroupArchiveActions(dialog: GroupDialogState) {
  const t = useTranslations("adminCore");
  const locale = useAppLocale();
  const trpc = useTRPC();
  const qc = useQueryClient();
  const refusal = useRecordChangedRefusal(() => invalidateAdmin(qc, trpc));

  const archiveGroupMut = useMutation(
    trpc.admin.archiveReportingGroup.mutationOptions({
      onSuccess: () => {
        invalidateAdmin(qc, trpc);
        toast.success(t("groups.toastArchived"));
        dialog.closeArchive();
      },
      // The open window names the reason; a changed record needs a fresh row.
      onError: (error) => {
        if (isRecordChangedError(error)) dialog.closeArchive();
        return refusal()(error);
      },
    }),
  );

  const restoreGroupMut = useMutation(
    trpc.admin.saveReportingGroup.mutationOptions({
      onSuccess: () => {
        invalidateAdmin(qc, trpc);
        toast.success(t("groups.toastRestored"));
      },
      onError: refusal((err) => {
        toast.error(formatClientErrorMessage(t("groups.toastSaveFailed"), err, locale));
      }),
    }),
  );
  const restoreLock = useRef(false);

  const { archiveTarget } = dialog;

  return {
    restoringId: restoreGroupMut.isPending ? restoreGroupMut.variables.id : undefined,
    isArchiving: archiveGroupMut.isPending,
    archiveFailure: mutationFailure(archiveGroupMut.error, t("mutationErrors.archiveGroup")),
    openArchive: (group: AdminGroupView, trigger?: HTMLButtonElement) => {
      archiveGroupMut.reset();
      dialog.openArchive(group, trigger);
    },
    archive: () => {
      if (!archiveTarget) return;
      archiveGroupMut.mutate({
        groupId: archiveTarget.id,
        ...expectedUpdatedAtField(archiveTarget.updatedAt),
      });
    },
    restore: (group: AdminGroupView) => {
      if (restoreGroupMut.isPending || restoreLock.current) return;
      restoreLock.current = true;
      restoreGroupMut.mutate(
        {
          id: group.id,
          name: group.name,
          description: group.description,
          archived: false,
          headUserId: group.headUserId,
          ...expectedUpdatedAtField(group.updatedAt),
        },
        {
          onSettled: () => {
            restoreLock.current = false;
          },
        },
      );
    },
  };
}

function useGroupCommands(dialog: GroupDialogState) {
  const trpc = useTRPC();
  const qc = useQueryClient();
  const groupSave = useGroupSave(dialog.closeDialog);
  const archiveActions = useGroupArchiveActions(dialog);
  const showLatest = useFreshAdminRecord({
    select: (snapshot) => snapshot.groups,
    recordId: dialog.editingGroup?.id,
    applyFresh: dialog.applyFreshGroup,
    resetSave: groupSave.reset,
    afterFresh: () =>
      Promise.all([
        qc.invalidateQueries(trpc.admin.listGroupProducts.pathFilter()),
        qc.invalidateQueries(trpc.admin.listProductGroupOwnership.pathFilter()),
      ]),
  });

  return {
    isSaving: groupSave.isSaving,
    saveFailure: groupSave.failure,
    recordChanged: groupSave.recordChanged,
    showLatest,
    ...archiveActions,
    openDialog: (group: AdminGroupView | null) => {
      groupSave.reset();
      dialog.openDialog(group);
    },
    closeDialog: () => {
      groupSave.reset();
      dialog.closeDialog();
    },
    save: () => groupSave.save({ form: dialog.form, editingGroup: dialog.editingGroup }),
  };
}

function useGroupsTab(groups: AdminGroupView[], users: AdminUserView[]) {
  const { headCandidates, headById } = useGroupLeadCandidates(users);
  const filters = useGroupFilters(groups);
  const dialog = useGroupDialogState();
  const commands = useGroupCommands(dialog);

  return {
    headCandidates,
    headById,
    filters,
    dialog,
    commands,
    activeGroupCount: groups.filter((group) => !group.archived).length,
  };
}

export function GroupsTab({ groups, users, products }: GroupsTabProps): JSX.Element {
  const t = useTranslations("adminCore");
  const tab = useGroupsTab(groups, users);
  const { dialog, commands, filters } = tab;
  const currentEditingGroup = groups.find((group) => group.id === dialog.editingGroup?.id);

  return (
    <>
      <div className="space-y-4" data-testid="groups-tab">
        <GroupsTabHeader
          activeCount={filters.filteredGroups.filter((group) => !group.archived).length}
          totalCount={filters.filteredGroups.length}
          archiveFilter={filters.archiveFilter}
          onArchiveFilterChange={filters.setArchiveFilter}
          search={filters.search}
          onSearchChange={filters.setSearch}
          onAdd={() => commands.openDialog(null)}
        />

        <GroupsTable
          groups={filters.filteredGroups}
          headById={tab.headById}
          activeGroupCount={tab.activeGroupCount}
          restoringId={commands.restoringId}
          onEdit={commands.openDialog}
          onArchive={commands.openArchive}
          onRestore={commands.restore}
        />

        {filters.filteredGroups.length === 0 &&
          (groups.length > 0 ? (
            <EmptyState title={t("groups.emptySearch")} />
          ) : (
            <SetupEmptyState
              title={t("groups.empty")}
              addLabel={t("groups.add")}
              onAdd={() => commands.openDialog(null)}
            />
          ))}
      </div>

      {dialog.showDialog && (
        <GroupEditDialog
          key={dialog.reloadKey}
          editingGroup={dialog.editingGroup}
          form={dialog.form}
          onFormChange={dialog.setForm}
          headCandidates={tab.headCandidates}
          products={products}
          canArchive={currentEditingGroup?.archived === true || tab.activeGroupCount > 1}
          canSave={dialog.form.name.trim().length > 0 && !commands.isSaving}
          isSaving={commands.isSaving}
          failure={commands.saveFailure}
          recordChanged={commands.recordChanged}
          onShowLatest={commands.showLatest}
          onSave={commands.save}
          onClose={commands.closeDialog}
        />
      )}

      <ConfirmDeleteDialog
        open={dialog.archiveTarget !== null}
        title={t("groups.archiveTitle")}
        preview={dialog.archiveTarget ? dialog.archiveTarget.name : ""}
        subtitle={t("groups.archiveSubtitle")}
        reversible
        tone="primary"
        confirmLabel={t("groups.archive")}
        pendingLabel={t("groups.archiving")}
        isPending={commands.isArchiving}
        failure={commands.archiveFailure}
        triggerRef={dialog.archiveTriggerRef}
        onConfirm={commands.archive}
        onCancel={dialog.closeArchive}
      />
    </>
  );
}
