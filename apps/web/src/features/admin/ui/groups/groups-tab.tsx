"use client";

import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { SetupEmptyState } from "../../../../shared/ui/feedback/admin-states/setup-empty-state";
import type {
  AdminGroupView,
  AdminProductView,
  AdminUserView,
} from "../../model/admin-types/admin-types";
import { ResetCatalogFilters } from "../reset-catalog-filters";
import { GroupEditDialog } from "./group-edit-dialog";
import { GroupsTabHeader } from "./groups-tab-header";
import { type GroupsTabState, useGroupsTab } from "./groups-tab-hooks/use-groups-tab";
import { GroupsTable } from "./groups-table";

interface GroupsTabProps {
  readonly groups: AdminGroupView[];
  readonly users: AdminUserView[];
  // Product roster for the «Products attached» section inside the edit
  // dialog. Required: a missing roster must fail the build, never render as
  // a valid-looking "no products" state.
  readonly products: AdminProductView[];
}

interface GroupsTabContentProps {
  readonly groups: AdminGroupView[];
  readonly tab: GroupsTabState;
}

// The add buttons pass their click event; the command takes a group or null.
function openNewGroup(commands: GroupsTabState["commands"]): () => void {
  return () => {
    commands.openDialog(null);
  };
}

function GroupsTabContent({ groups, tab }: GroupsTabContentProps) {
  const { filters, commands } = tab;
  return (
    <div className="space-y-4" data-testid="groups-tab">
      <GroupsTabHeader
        activeCount={filters.filteredGroups.filter((group) => !group.archived).length}
        totalCount={filters.filteredGroups.length}
        archiveFilter={filters.archiveFilter}
        onArchiveFilterChange={filters.setArchiveFilter}
        search={filters.search}
        onSearchChange={filters.setSearch}
        onAdd={openNewGroup(commands)}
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

      <GroupsEmptyState groups={groups} tab={tab} />
    </div>
  );
}

function GroupsEmptyState({ groups, tab }: GroupsTabContentProps) {
  const t = useTranslations("adminCore");
  if (tab.filters.filteredGroups.length > 0) return null;
  if (groups.length > 0)
    return (
      <EmptyState
        title={t("groups.emptySearch")}
        action={<ResetCatalogFilters onReset={tab.filters.resetFilters} />}
      />
    );
  return (
    <SetupEmptyState
      title={t("groups.empty")}
      addLabel={t("groups.add")}
      onAdd={openNewGroup(tab.commands)}
    />
  );
}

interface GroupsTabDialogsProps {
  readonly tab: GroupsTabState;
  readonly products: AdminProductView[];
  readonly currentEditingGroup: AdminGroupView | undefined;
  readonly t: AppTranslator<"adminCore">;
}

function GroupsTabDialogs({ tab, products, currentEditingGroup, t }: GroupsTabDialogsProps) {
  return (
    <>
      <GroupEditDialogSlot
        tab={tab}
        products={products}
        currentEditingGroup={currentEditingGroup}
      />
      <GroupArchiveDialog tab={tab} t={t} />
    </>
  );
}

interface GroupEditDialogSlotProps {
  readonly tab: GroupsTabState;
  readonly products: AdminProductView[];
  readonly currentEditingGroup: AdminGroupView | undefined;
}

function GroupEditDialogSlot({ tab, products, currentEditingGroup }: GroupEditDialogSlotProps) {
  const { dialog, commands } = tab;
  return (
    dialog.showDialog && (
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
    )
  );
}

interface GroupArchiveDialogProps {
  readonly tab: GroupsTabState;
  readonly t: AppTranslator<"adminCore">;
}

function GroupArchiveDialog({ tab, t }: GroupArchiveDialogProps) {
  const { dialog, commands } = tab;
  return (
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
  );
}

export function GroupsTab({ groups, users, products }: GroupsTabProps): JSX.Element {
  const t = useTranslations("adminCore");
  const tab = useGroupsTab(groups, users);
  const { dialog } = tab;
  const currentEditingGroup = groups.find((group) => group.id === dialog.editingGroup?.id);

  return (
    <>
      <GroupsTabContent groups={groups} tab={tab} />
      <GroupsTabDialogs
        tab={tab}
        products={products}
        currentEditingGroup={currentEditingGroup}
        t={t}
      />
    </>
  );
}
