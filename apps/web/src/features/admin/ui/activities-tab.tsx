"use client";

import { type JSX, useMemo } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../shared/ui/dialogs/confirm-delete-dialog";
import { SharedStaleNotice } from "../../../shared/ui/feedback/stale-data/shared-stale-notice";
import { PlusIcon } from "../../../shared/ui/icons/action-icons";
import {
  TabCountParts,
  TabFilter,
  TabHeader,
  TabPrimaryButton,
  TabSearch,
} from "../../../shared/ui/tabs/tab-header";
import type {
  AdminGroupView,
  AdminProductView,
  AdminUserView,
} from "../model/admin-types/admin-types";
import { ActivitiesTable } from "./activities-table/activities-table";
import { ActivityEditDialog } from "./activities-table/activity-edit-dialog";
import { AdminQueryIssue } from "./activities-table/admin-query-issue";
import { AdminTabSkeleton } from "./activities-table/admin-skeleton";
import {
  type ActivityArchiveScope,
  useActivitiesTabState,
} from "./products-tab/use-activities-tab-state";

interface ActivitiesTabProps {
  readonly groups: readonly AdminGroupView[];
  readonly users: readonly AdminUserView[];
  readonly products: readonly AdminProductView[];
}

// Pickers offer active rows only; the name lookup reads the full group list so
// an activity still resolves to a name after its group is archived.
function useActivityPickerData(
  groups: readonly AdminGroupView[],
  products: readonly AdminProductView[],
  selectedGroupId: string | null,
) {
  const activeGroups = useMemo(() => groups.filter((group) => !group.archived), [groups]);

  return {
    groupOptions: useMemo(() => {
      if (!selectedGroupId || activeGroups.some((group) => group.id === selectedGroupId)) {
        return activeGroups;
      }
      const selectedGroup = groups.find((group) => group.id === selectedGroupId);
      return selectedGroup ? [...activeGroups, selectedGroup] : activeGroups;
    }, [activeGroups, groups, selectedGroupId]),
    activeProducts: useMemo(
      () => products.filter((product) => product.status === "active"),
      [products],
    ),
    groupNameById: useMemo(() => new Map(groups.map((group) => [group.id, group.name])), [groups]),
  };
}

type ActivitiesTabState = ReturnType<typeof useActivitiesTabState>;

export function ActivitiesTab({ groups, users, products }: ActivitiesTabProps): JSX.Element {
  const t = useTranslations("adminCore");
  const state = useActivitiesTabState();
  const { groupOptions, activeProducts, groupNameById } = useActivityPickerData(
    groups,
    products,
    state.form.groupId,
  );

  // A failed reload must not take the open form away with the typed text.
  if (state.isError && !state.showDialog) {
    return <AdminQueryIssue description={t("shell.loadActivitiesError")} onRetry={state.retry} />;
  }

  return (
    <>
      <ActivitiesTabContent state={state} users={users} groupNameById={groupNameById} />
      <ActivitiesTabDialogs state={state} groups={groupOptions} products={activeProducts} />
    </>
  );
}

interface ActivitiesTabContentProps {
  readonly state: ActivitiesTabState;
  readonly users: readonly AdminUserView[];
  readonly groupNameById: ReadonlyMap<string, string>;
}

function ActivitiesTabContent({ state, users, groupNameById }: ActivitiesTabContentProps) {
  return (
    <div className="space-y-4">
      {state.stale ? <SharedStaleNotice {...state.stale} onRetry={state.retry} /> : null}
      <ActivitiesTabHeader
        activeCount={state.activeActivities.length}
        archivedCount={state.archivedActivities.length}
        localSearch={state.localSearch}
        onLocalSearchChange={state.setLocalSearch}
        archiveScope={state.archiveScope}
        onArchiveScopeChange={state.setArchiveScope}
        onAdd={state.openAdd}
      />
      {state.isLoading ? (
        <AdminTabSkeleton variant="table" />
      ) : (
        <ActivitiesTabList state={state} users={users} groupNameById={groupNameById} />
      )}
    </div>
  );
}

interface ActivitiesTabListProps {
  readonly state: ActivitiesTabState;
  readonly users: readonly AdminUserView[];
  readonly groupNameById: ReadonlyMap<string, string>;
}

function ActivitiesTabList({ state, users, groupNameById }: ActivitiesTabListProps) {
  return (
    <ActivitiesTable
      activeActivities={state.activeActivities}
      isFiltering={state.isFiltering}
      archiveScope={state.archiveScope}
      onAdd={state.openAdd}
      archivedActivities={state.archivedActivities}
      groupNameById={groupNameById}
      users={users}
      expandedId={state.expandedId}
      onToggleExpand={state.toggleExpand}
      onEdit={state.openEdit}
      onArchive={state.openArchive}
      onRestore={state.handleRestore}
      isArchiving={state.isArchiving}
      restoringId={state.restoringId}
    />
  );
}

interface ActivitiesTabDialogsProps {
  readonly state: ActivitiesTabState;
  readonly groups: readonly AdminGroupView[];
  readonly products: readonly AdminProductView[];
}

function ActivitiesTabDialogs({ state, groups, products }: ActivitiesTabDialogsProps) {
  return (
    <>
      <ActivitiesEditDialog state={state} groups={groups} products={products} />
      <ActivityArchiveDialog state={state} />
    </>
  );
}

interface ActivitiesEditDialogProps {
  readonly state: ActivitiesTabState;
  readonly groups: readonly AdminGroupView[];
  readonly products: readonly AdminProductView[];
}

function ActivitiesEditDialog({ state, groups, products }: ActivitiesEditDialogProps) {
  return (
    state.showDialog && (
      <ActivityEditDialog
        key={state.reloadKey}
        editingActivity={state.editingActivity}
        form={state.form}
        onFormChange={state.setForm}
        groups={groups}
        products={products}
        canSave={state.canSave}
        isSaving={state.isSaving}
        failure={state.saveFailure}
        recordChanged={state.recordChanged}
        onShowLatest={state.showLatest}
        onSave={state.handleSave}
        onClose={state.closeDialog}
      />
    )
  );
}

interface ActivityArchiveDialogProps {
  readonly state: ActivitiesTabState;
}

function ActivityArchiveDialog({ state }: ActivityArchiveDialogProps) {
  const t = useTranslations("adminCore");
  return (
    <ConfirmDeleteDialog
      open={state.pendingArchive !== null}
      title={t("activities.archiveTitle")}
      preview={state.pendingArchive?.name ?? ""}
      subtitle={t("activities.archiveSubtitle")}
      consequence={t("activities.archiveConsequence")}
      confirmLabel={t("activities.archive")}
      pendingLabel={t("activities.archiving")}
      isPending={state.isArchiving}
      failure={state.archiveFailure}
      tone="primary"
      reversible
      triggerRef={state.archiveTriggerRef}
      onConfirm={state.confirmArchive}
      onCancel={state.closeArchive}
    />
  );
}

interface ActivitiesTabHeaderProps {
  readonly activeCount: number;
  readonly archivedCount: number;
  readonly localSearch: string;
  readonly onLocalSearchChange: (next: string) => void;
  readonly archiveScope: ActivityArchiveScope;
  readonly onArchiveScopeChange: (next: ActivityArchiveScope) => void;
  readonly onAdd: () => void;
}

interface ActivitiesTabCountProps {
  readonly activeCount: number;
  readonly archivedCount: number;
}

function ActivitiesTabCount({ activeCount, archivedCount }: ActivitiesTabCountProps) {
  const t = useTranslations("adminCore");
  return (
    <TabCountParts
      parts={[
        t("activities.countActive", { activeCount }),
        t("activities.countArchived", { archivedCount }),
      ]}
    />
  );
}

interface ActivitiesTabSearchProps {
  readonly value: string;
  readonly onChange: (next: string) => void;
}

function ActivitiesTabSearch({ value, onChange }: ActivitiesTabSearchProps) {
  const t = useTranslations("adminCore");
  return (
    <TabSearch
      value={value}
      onChange={onChange}
      placeholder={t("activities.filterPlaceholder")}
      testId="activities-local-search"
      ariaLabel={t("activities.filterAria")}
    />
  );
}

interface ActivitiesArchiveScopeFilterProps {
  readonly archiveScope: ActivityArchiveScope;
  readonly onArchiveScopeChange: (next: ActivityArchiveScope) => void;
}

// Finding 17·admin1-9: the archive used to sit below the active rows with no
// way to address it; it now shares the groups' address-backed archive filter.
function ActivitiesArchiveScopeFilter({
  archiveScope,
  onArchiveScopeChange,
}: ActivitiesArchiveScopeFilterProps) {
  const t = useTranslations("adminCore");
  const scopeOptions = [
    { value: "active", label: t("activities.filterActive") },
    { value: "archived", label: t("activities.filterArchived") },
    { value: "all", label: t("activities.filterAll") },
  ] as const;
  return (
    <TabFilter
      value={archiveScope}
      onChange={(next) => {
        onArchiveScopeChange(
          scopeOptions.find((option) => option.value === next)?.value ?? "active",
        );
      }}
      options={scopeOptions}
      testId="activities-archive-filter"
      ariaLabel={t("activities.filterArchiveAria")}
    />
  );
}

function ActivitiesTabHeader(props: ActivitiesTabHeaderProps) {
  const t = useTranslations("adminCore");
  return (
    <TabHeader
      title={t("activities.title")}
      description={t("activities.description")}
      count={
        <ActivitiesTabCount activeCount={props.activeCount} archivedCount={props.archivedCount} />
      }
      filters={<ActivitiesArchiveScopeFilter {...props} />}
      filtersActiveCount={
        // The default «Active» scope already hides archived activities: it counts.
        props.archiveScope === "all" ? 0 : 1
      }
      search={
        <ActivitiesTabSearch value={props.localSearch} onChange={props.onLocalSearchChange} />
      }
      actions={
        <TabPrimaryButton
          label={t("activities.add")}
          ariaLabel={t("activities.addAria")}
          icon={<PlusIcon />}
          onClick={props.onAdd}
        />
      }
    />
  );
}
