"use client";

import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { SetupEmptyState } from "../../../../shared/ui/feedback/admin-states/setup-empty-state";
import type { AdminGroupView, AdminUserView } from "../../model/admin-types/admin-types";
import { userGroupFilterOptions } from "../../model/timezone-options/user-table-filters";
import { ResetCatalogFilters } from "../reset-catalog-filters";
import { UsersTable } from "../users-tab/users-table";
import { useUsersTabState } from "./use-users-tab-state";
import { UserEditDialog } from "./user-edit-dialog";
import { UsersTabHeader } from "./users-tab-header";

interface UsersTabProps {
  readonly users: AdminUserView[];
  readonly groups: AdminGroupView[];
}

type UsersTabState = ReturnType<typeof useUsersTabState>;

interface UsersTabContentProps {
  readonly users: AdminUserView[];
  readonly state: UsersTabState;
  readonly groupFilterOptions: readonly { readonly value: string; readonly label: string }[];
}

function UsersTabContent({ users, state, groupFilterOptions }: UsersTabContentProps) {
  return (
    // The mobile picker already names the selected section.
    <div className="space-y-2 sm:space-y-4 max-sm:[&>header>div_h2]:sr-only max-sm:[&>header]:gap-2">
      <UsersTabHeader
        userCount={state.filters.filteredUsers.length}
        filters={state.filters}
        groupFilterOptions={groupFilterOptions}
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
        <UsersEmptyState
          onReset={state.filters.resetFilters}
          hasData={users.length > 0}
          onAdd={state.openAdd}
        />
      )}
    </div>
  );
}

interface UsersTabDialogsProps {
  readonly state: UsersTabState;
  readonly t: AppTranslator<"adminCore">;
  readonly common: AppTranslator<"common">;
}

function UsersTabDialogs({ state, t, common }: UsersTabDialogsProps) {
  return (
    <>
      <UsersTabEditDialog state={state} />
      <UserDeleteDialog state={state} t={t} common={common} />
      <DeactivateUserDialog deactivation={state.deactivation} isPending={state.deactivatePending} />
      <GroupChangeDialog state={state} />
    </>
  );
}

interface UsersTabEditDialogProps {
  readonly state: UsersTabState;
}

function UsersTabEditDialog({ state }: UsersTabEditDialogProps) {
  return (
    state.showDialog && (
      <UserEditDialog
        key={state.reloadKey}
        editingUser={state.editingUser}
        duplicateEmail={state.duplicateEmail}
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
    )
  );
}

interface UserDeleteDialogProps {
  readonly state: UsersTabState;
  readonly t: AppTranslator<"adminCore">;
  readonly common: AppTranslator<"common">;
}

function UserDeleteDialog({ state, t, common }: UserDeleteDialogProps) {
  return (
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
  );
}

export function UsersTab({ users, groups }: UsersTabProps): JSX.Element {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  const locale = useAppLocale();
  const state = useUsersTabState(users, groups);
  const groupFilterOptions = userGroupFilterOptions(groups, locale);

  return (
    <>
      <UsersTabContent users={users} state={state} groupFilterOptions={groupFilterOptions} />
      <UsersTabDialogs state={state} t={t} common={common} />
    </>
  );
}

interface DeactivateUserDialogProps {
  readonly deactivation: UsersTabState["deactivation"];
  readonly isPending: boolean;
}

function DeactivateUserDialog(props: DeactivateUserDialogProps) {
  const t = useTranslations("adminCore");
  const { target } = props.deactivation;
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
      isPending={props.isPending}
      failure={props.deactivation.failure}
      restoreFocusRef={props.deactivation.triggerRef}
      onConfirm={props.deactivation.confirm}
      onClose={props.deactivation.cancel}
    />
  );
}

function GroupChangeDialog({ state }: { readonly state: UsersTabState }) {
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
  onReset,
  onAdd,
}: {
  readonly hasData: boolean;
  readonly onReset: () => void;
  readonly onAdd: () => void;
}) {
  const t = useTranslations("adminCore");
  if (hasData)
    return (
      <EmptyState
        title={t("users.emptySearch")}
        action={<ResetCatalogFilters onReset={onReset} />}
      />
    );
  return (
    <SetupEmptyState
      title={t("users.empty")}
      needs={["groups"]}
      addLabel={t("users.add")}
      onAdd={onAdd}
    />
  );
}
