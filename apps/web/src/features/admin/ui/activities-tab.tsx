"use client";

import type { ProjectActivity } from "@weeklyreport/shared";
import { type JSX, useMemo } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../shared/ui/dialogs/confirm-delete-dialog";
import { PlusIcon } from "../../../shared/ui/icons/action-icons";
import { TabHeader, TabSearch } from "../../../shared/ui/tabs/tab-header";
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

  if (state.isError) {
    return <AdminQueryIssue description={t("shell.loadActivitiesError")} onRetry={state.retry} />;
  }

  return (
    <>
      <div className="space-y-4">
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
            archivedActivities={state.archivedActivities}
            groupNameById={groupNameById}
            users={users}
            expandedId={state.expandedId}
            onToggleExpand={state.toggleExpand}
            onEdit={state.openEdit}
            onArchive={state.setPendingArchive}
            onRestore={state.handleRestore}
            isArchiving={state.isArchiving}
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
  readonly canSave: boolean;
  readonly isSaving: boolean;
  readonly handleSave: () => void;
  readonly closeDialog: () => void;
  readonly pendingArchive: ProjectActivity | null;
  readonly setPendingArchive: (activity: ProjectActivity | null) => void;
  readonly confirmArchive: () => void;
}

function ActivitiesTabDialogs({
  showDialog,
  editingActivity,
  form,
  setForm,
  groups,
  products,
  canSave,
  isSaving,
  handleSave,
  closeDialog,
  pendingArchive,
  setPendingArchive,
  confirmArchive,
}: ActivitiesTabDialogsProps) {
  const t = useTranslations("adminCore");
  return (
    <>
      {showDialog && (
        <ActivityEditDialog
          editingActivity={editingActivity}
          form={form}
          onFormChange={setForm}
          groups={groups}
          products={products}
          canSave={canSave}
          isSaving={isSaving}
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
        reversible
        onConfirm={confirmArchive}
        onCancel={() => setPendingArchive(null)}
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
      count={t("activities.count", { activeCount, archivedCount })}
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
        <button
          type="button"
          onClick={onAdd}
          className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center gap-2 rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-5 py-2 text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)]"
          aria-label={t("activities.addAria")}
        >
          <PlusIcon />
          {t("activities.add")}
        </button>
      }
    />
  );
}
