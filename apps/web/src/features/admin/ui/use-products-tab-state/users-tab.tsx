"use client";

import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { SetupEmptyState } from "../../../../shared/ui/feedback/admin-states/setup-empty-state";
import type { AdminGroupView, AdminUserView } from "../../model/admin-types/admin-types";
import { userGroupFilterOptions } from "../../model/timezone-options/user-table-filters";
import { UsersTable } from "../users-tab/users-table";
import { useUsersTabState } from "./use-users-tab-state";
import { UserEditDialog } from "./user-edit-dialog";
import { UsersTabHeader } from "./users-tab-header";

interface UsersTabProps {
  readonly users: AdminUserView[];
  readonly groups: AdminGroupView[];
}

export function UsersTab({ users, groups }: UsersTabProps): JSX.Element {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  const locale = useAppLocale();
  const state = useUsersTabState(users, groups);

  return (
    <>
      <div className="space-y-4">
        <UsersTabHeader
          userCount={state.filters.filteredUsers.length}
          filters={state.filters}
          groupFilterOptions={userGroupFilterOptions(groups, locale)}
          onAdd={state.openAdd}
        />

        <UsersTable
          users={state.filters.filteredUsers}
          deactivatePending={state.deactivatePending}
          activatePending={state.activatePending}
          onEdit={state.openEdit}
          onDeactivate={state.deactivation.request}
          onActivate={state.activateUser}
          onDelete={state.openDelete}
        />
        {state.filters.filteredUsers.length === 0 && (
          <UsersEmptyState hasData={users.length > 0} onAdd={state.openAdd} />
        )}
      </div>

      {state.showDialog && (
        <UserEditDialog
          key={state.reloadKey}
          editingUser={state.editingUser}
          form={state.form}
          onFormChange={state.setForm}
          groupOptions={state.groupOptions}
          activeGroups={state.activeGroups}
          canSave={state.canSave}
          isSaving={state.isSaving}
          failure={state.saveFailure}
          recordChanged={state.recordChanged}
          onShowLatest={state.showLatest}
          onSave={state.handleSave}
          onClose={state.closeDialog}
        />
      )}

      <ConfirmDeleteDialog
        open={state.deleteTarget !== null}
        title={t("users.deleteTitle")}
        preview={state.deleteTarget ? state.deleteTarget.name : ""}
        subtitle={t("users.deleteBlockedHint")}
        reversible={false}
        confirmLabel={common("actions.delete")}
        isPending={state.deletePending}
        onConfirm={state.handleDelete}
        onCancel={state.cancelDelete}
        triggerRef={state.deleteTriggerRef}
      />

      <DeactivateUserDialog deactivation={state.deactivation} isPending={state.deactivatePending} />

      <GroupChangeDialog state={state} />
    </>
  );
}

function DeactivateUserDialog({
  deactivation,
  isPending,
}: {
  readonly deactivation: ReturnType<typeof useUsersTabState>["deactivation"];
  readonly isPending: boolean;
}) {
  const t = useTranslations("adminCore");
  const { target } = deactivation;
  if (!target) return null;
  return (
    <ConfirmationDialog
      open
      title={t("users.deactivateTitle")}
      description={
        <>
          <p className="mb-1 font-semibold break-words text-[var(--color-foreground)]">
            {target.name}
          </p>
          <p>{t("users.deactivateConsequence")}</p>
        </>
      }
      confirmLabel={t("users.deactivate")}
      pendingLabel={t("users.deactivating")}
      isPending={isPending}
      failure={deactivation.failure}
      restoreFocusRef={deactivation.triggerRef}
      onConfirm={deactivation.confirm}
      onClose={deactivation.cancel}
    />
  );
}

function GroupChangeDialog({ state }: { readonly state: ReturnType<typeof useUsersTabState> }) {
  const t = useTranslations("adminCore");
  return (
    <ConfirmationDialog
      open={state.showGroupChangeConfirm}
      title={t("users.groupChangeTitle")}
      description={t("users.groupChangeDescription")}
      confirmLabel={t("users.groupChangeConfirm")}
      isPending={state.isSaving}
      onConfirm={state.confirmGroupChange}
      onClose={state.cancelGroupChange}
    />
  );
}

function UsersEmptyState({
  hasData,
  onAdd,
}: {
  readonly hasData: boolean;
  readonly onAdd: () => void;
}) {
  const t = useTranslations("adminCore");
  if (hasData) return <EmptyState title={t("users.emptySearch")} />;
  return (
    <SetupEmptyState
      title={t("users.empty")}
      needs={["groups"]}
      addLabel={t("users.add")}
      onAdd={onAdd}
    />
  );
}
