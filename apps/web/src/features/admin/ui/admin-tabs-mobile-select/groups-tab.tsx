"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { type Dispatch, type JSX, type SetStateAction, useMemo, useState } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { invalidateAdmin } from "../../../../shared/lib/query/cache-keys";
import { useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { toReportingGroupInput } from "../../model/admin-types/admin";
import type {
  AdminGroupView,
  AdminProductView,
  AdminUserView,
} from "../../model/admin-types/admin-types";
import {
  EMPTY_GROUP_FORM,
  formFromGroup,
  type GroupFormData,
} from "../../model/admin-types/group-form";
import { type ArchiveFilterValue, GroupsTabHeader } from "../groups/groups-tab-header";
import { GroupEditDialog } from "./group-edit-dialog";
import { GroupsTable } from "./groups-table";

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

function useGroupFilters(groups: AdminGroupView[]) {
  const [search, setSearch] = useState("");
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilterValue>("active");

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
    setSearch,
    archiveFilter,
    setArchiveFilter,
    filteredGroups,
  };
}

interface GroupDialogState {
  readonly editingGroup: AdminGroupView | null;
  readonly archiveTarget: AdminGroupView | null;
  readonly setArchiveTarget: Dispatch<SetStateAction<AdminGroupView | null>>;
  readonly showDialog: boolean;
  readonly closeDialog: () => void;
  readonly form: GroupFormData;
  readonly setForm: Dispatch<SetStateAction<GroupFormData>>;
  readonly openDialog: (group: AdminGroupView | null) => void;
}

function useGroupDialogState(): GroupDialogState {
  const [editingGroup, setEditingGroup] = useState<AdminGroupView | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<AdminGroupView | null>(null);
  const [showDialog, setShowDialog] = useState(false);
  const [form, setForm] = useState<GroupFormData>(EMPTY_GROUP_FORM);

  // Add and Edit differ only by the group the form is seeded from.
  function openDialog(group: AdminGroupView | null) {
    setEditingGroup(group);
    setForm(group === null ? EMPTY_GROUP_FORM : formFromGroup(group));
    setShowDialog(true);
  }

  return {
    editingGroup,
    archiveTarget,
    setArchiveTarget,
    showDialog,
    closeDialog: () => setShowDialog(false),
    form,
    setForm,
    openDialog,
  };
}

function useGroupCommands(dialog: GroupDialogState) {
  const t = useTranslations("adminCore");
  const trpc = useTRPC();
  const qc = useQueryClient();

  const saveGroupMut = useMutation(
    trpc.admin.saveReportingGroup.mutationOptions({
      onSuccess: () => {
        invalidateAdmin(qc, trpc);
        toast.success(t("groups.toastSaved"));
        dialog.closeDialog();
      },
      onError: (err) => {
        toast.error(err.message);
      },
    }),
  );

  const archiveGroupMut = useMutation(
    trpc.admin.archiveReportingGroup.mutationOptions({
      onSuccess: () => {
        invalidateAdmin(qc, trpc);
        toast.success(t("groups.toastArchived"));
        dialog.setArchiveTarget(null);
      },
      onError: (err) => {
        toast.error(err.message);
      },
    }),
  );

  const { form, editingGroup, archiveTarget } = dialog;

  return {
    isSaving: saveGroupMut.isPending,
    save: () =>
      saveGroupMut.mutate(
        toReportingGroupInput(
          {
            ...form,
            headUserId: form.headUserId === "" ? null : form.headUserId,
          },
          editingGroup?.id,
        ),
      ),
    archive: () => {
      if (!archiveTarget) return;
      archiveGroupMut.mutate({ groupId: archiveTarget.id });
      // This command closes after dispatch; cache refresh reports the result.
      dialog.setArchiveTarget(null);
    },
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
          onAdd={() => dialog.openDialog(null)}
        />

        <GroupsTable
          groups={filters.filteredGroups}
          headById={tab.headById}
          activeGroupCount={tab.activeGroupCount}
          onEdit={dialog.openDialog}
          onArchive={dialog.setArchiveTarget}
        />

        {filters.filteredGroups.length === 0 && (
          <div className="rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface-empty)] p-8 text-center text-sm text-[var(--color-muted-foreground)]">
            {groups.length > 0 ? t("groups.emptySearch") : t("groups.empty")}
          </div>
        )}
      </div>

      {dialog.showDialog && (
        <GroupEditDialog
          editingGroup={dialog.editingGroup}
          form={dialog.form}
          onFormChange={dialog.setForm}
          headCandidates={tab.headCandidates}
          products={products}
          canArchive={currentEditingGroup?.archived === true || tab.activeGroupCount > 1}
          canSave={dialog.form.name.trim().length > 0 && !commands.isSaving}
          isSaving={commands.isSaving}
          onSave={commands.save}
          onClose={dialog.closeDialog}
        />
      )}

      <ConfirmDeleteDialog
        open={dialog.archiveTarget !== null}
        title={t("groups.archiveTitle")}
        preview={dialog.archiveTarget ? dialog.archiveTarget.name : ""}
        subtitle={t("groups.archiveSubtitle")}
        reversible
        confirmLabel={t("groups.archive")}
        onConfirm={commands.archive}
        onCancel={() => dialog.setArchiveTarget(null)}
      />
    </>
  );
}
