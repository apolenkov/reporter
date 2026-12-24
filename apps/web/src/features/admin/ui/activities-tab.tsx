"use client";

import type { ProjectActivity } from "@weeklyreport/shared";
import { type JSX, type RefObject, useMemo } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../shared/ui/dialogs/confirm-delete-dialog";
import { StaleDataNotice } from "../../../shared/ui/feedback/stale-data/stale-data-notice";
import { PlusIcon } from "../../../shared/ui/icons/action-icons";
import {
  TabCountParts,
  TabHeader,
  TabPrimaryButton,
  TabSearch,
} from "../../../shared/ui/tabs/tab-header";
import type { ActivityFormData } from "../model/activity-form";
import type {
  AdminGroupView,
  AdminProductView,
  AdminUserView,
} from "../model/admin-types/admin-types";
import { ActivitiesTable } from "./activities-table/activities-table";
import { ActivityEditDialog } from "./activities-table/activity-edit-dialog";
import { AdminQueryIssue } from "./activities-table/admin-query-issue";
import { AdminTabSkeleton } from "./activities-table/admin-skeleton";
import { useActivitiesTabState } from "./products-tab/use-activities-tab-state";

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
      <div className="space-y-4">
        {state.stale ? <StaleDataNotice {...state.stale} onRetry={state.retry} /> : null}
        <ActivitiesTabHeader
          activeCount={state.activeActivities.length}
          archivedCount={state.archivedActivities.length}
          localSearch={state.localSearch}
          onLocalSearchChange={state.setLocalSearch}
          onAdd={state.openAdd}
        />

        {state.isLoading ? (
          <AdminTabSkeleton variant="table" />
        ) : (
          <ActivitiesTable
            activeActivities={state.activeActivities}
            isFiltering={state.isFiltering}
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
        )}
      </div>

      <ActivitiesTabDialogs {...state} groups={groupOptions} products={activeProducts} />
    </>
  );
}

interface ActivitiesTabDialogsProps {
  readonly showDialog: boolean;
  readonly editingActivity: ProjectActivity | null;
  readonly form: ActivityFormData;
  readonly setForm: (form: ActivityFormData) => void;
  readonly groups: readonly AdminGroupView[];
  readonly products: readonly AdminProductView[];
  readonly reloadKey: number;
  readonly recordChanged: boolean;
  readonly showLatest: () => Promise<void>;
  readonly canSave: boolean;
  readonly isSaving: boolean;
  readonly saveFailure: string | undefined;
  readonly handleSave: () => void;
  readonly closeDialog: () => void;
  readonly pendingArchive: ProjectActivity | null;
  readonly archiveTriggerRef: RefObject<HTMLElement | null>;
  readonly closeArchive: () => void;
  readonly confirmArchive: () => void;
  readonly isArchiving: boolean;
  readonly archiveFailure: string | undefined;
}

function ActivitiesTabDialogs({
  showDialog,
  editingActivity,
  form,
  setForm,
  groups,
  products,
  reloadKey,
  recordChanged,
  showLatest,
  canSave,
  isSaving,
  saveFailure,
  handleSave,
  closeDialog,
  pendingArchive,
  archiveTriggerRef,
  closeArchive,
  confirmArchive,
  isArchiving,
  archiveFailure,
}: ActivitiesTabDialogsProps) {
  const t = useTranslations("adminCore");
  return (
    <>
      {showDialog && (
        <ActivityEditDialog
          key={reloadKey}
          editingActivity={editingActivity}
          form={form}
          onFormChange={setForm}
          groups={groups}
          products={products}
          canSave={canSave}
          isSaving={isSaving}
          failure={saveFailure}
          recordChanged={recordChanged}
          onShowLatest={showLatest}
          onSave={handleSave}
          onClose={closeDialog}
        />
      )}

      <ConfirmDeleteDialog
        open={pendingArchive !== null}
        title={t("activities.archiveTitle")}
        preview={pendingArchive?.name ?? ""}
        subtitle={t("activities.archiveSubtitle")}
        consequence={t("activities.archiveConsequence")}
        confirmLabel={t("activities.archive")}
        pendingLabel={t("activities.archiving")}
        isPending={isArchiving}
        failure={archiveFailure}
        tone="primary"
        reversible
        triggerRef={archiveTriggerRef}
        onConfirm={confirmArchive}
        onCancel={closeArchive}
      />
    </>
  );
}

interface ActivitiesTabHeaderProps {
  readonly activeCount: number;
  readonly archivedCount: number;
  readonly localSearch: string;
  readonly onLocalSearchChange: (next: string) => void;
  readonly onAdd: () => void;
}

function ActivitiesTabHeader({
  activeCount,
  archivedCount,
  localSearch,
  onLocalSearchChange,
  onAdd,
}: ActivitiesTabHeaderProps) {
  const t = useTranslations("adminCore");
  return (
    <TabHeader
      title={t("activities.title")}
      description={t("activities.description")}
      count={
        <TabCountParts
          parts={[
            t("activities.countActive", { activeCount }),
            t("activities.countArchived", { archivedCount }),
          ]}
        />
      }
      search={
        <TabSearch
          value={localSearch}
          onChange={onLocalSearchChange}
          placeholder={t("activities.filterPlaceholder")}
          testId="activities-local-search"
          ariaLabel={t("activities.filterAria")}
        />
      }
      actions={
        <TabPrimaryButton
          label={t("activities.add")}
          ariaLabel={t("activities.addAria")}
          icon={<PlusIcon />}
          onClick={onAdd}
        />
      }
    />
  );
}
