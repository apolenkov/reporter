"use client";

import type { Dispatch, RefObject, SetStateAction } from "react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { mutationFailure } from "../../../../shared/lib/errors/mutation-error-message";
import type { AdminUserFormInput } from "../../model/admin-form-inputs";
import { MissingUserGroupError } from "../../model/admin-form-inputs";
import { toAdminUserInput } from "../../model/admin-types/admin";
import type { AdminGroupView, AdminUserView } from "../../model/admin-types/admin-types";
import { emptyForm, formFromUser, type UserFormData } from "../../model/timezone-options/user-form";
import {
  filterAdminUsers,
  type UserGroupFilter,
  type UserRoleFilter,
  type UserStatusFilter,
} from "../../model/timezone-options/user-table-filters";
import { useUserMutations } from "../../model/timezone-options/users-tab-mutations";

interface UseUsersTabStateResult {
  filters: UsersFilterState;
  showGroupChangeConfirm: boolean;
  isSaving: boolean;
  canSave: boolean;
  deactivatePending: boolean;
  activatePending: boolean;
  deletePending: boolean;
  handleSave: () => void;
  confirmGroupChange: () => void;
  cancelGroupChange: () => void;
  deactivation: UserDeactivation;
  activateUser: (user: AdminUserView) => void;
  deleteTarget: AdminUserView | null;
  deleteTriggerRef: RefObject<HTMLElement | null>;
  cancelDelete: () => void;
  openDelete: (user: AdminUserView, trigger: HTMLButtonElement) => void;
  handleDelete: () => void;
  editingUser: AdminUserView | null;
  showDialog: boolean;
  form: AdminUserFormInput;
  setForm: Dispatch<SetStateAction<AdminUserFormInput>>;
  activeGroups: AdminGroupView[];
  groupOptions: AdminGroupView[];
  closeDialog: () => void;
  openAdd: () => void;
  openEdit: (user: AdminUserView) => void;
}

// State of the deactivation confirmation: it opens for one user, waits for the
// server and keeps the reason of a refusal, for example the last active admin.
interface UserDeactivation {
  readonly target: AdminUserView | null;
  readonly failure: string | undefined;
  readonly request: (user: AdminUserView) => void;
  readonly cancel: () => void;
  readonly confirm: () => void;
}

function changesUserGroup(editingUser: AdminUserView | null, form: UserFormData): boolean {
  return editingUser !== null && form.groupId !== editingUser.groupId;
}

function canSaveUser(form: UserFormData, isSaving: boolean): boolean {
  return (
    form.lastName.trim().length > 0 &&
    form.firstName.trim().length > 0 &&
    (form.role === "viewer" || Boolean(form.groupId?.trim())) &&
    !isSaving
  );
}

// The picker lists active groups plus — only while editing a user who still
// sits in an archived one — that archived group, so the form never drops it.
function useUserFormGroups(groups: AdminGroupView[], selectedGroupId: string | null) {
  const activeGroups = useMemo(() => groups.filter((group) => !group.archived), [groups]);
  const groupOptions = useMemo(() => {
    if (!selectedGroupId || activeGroups.some((group) => group.id === selectedGroupId)) {
      return activeGroups;
    }
    const assignedArchivedGroup = groups.find((group) => group.id === selectedGroupId);
    return assignedArchivedGroup ? [...activeGroups, assignedArchivedGroup] : activeGroups;
  }, [activeGroups, selectedGroupId, groups]);
  return { activeGroups, groupOptions };
}

export interface UsersFilterState {
  readonly search: string;
  readonly setSearch: (next: string) => void;
  readonly roleFilter: UserRoleFilter;
  readonly setRoleFilter: (next: UserRoleFilter) => void;
  readonly groupFilter: UserGroupFilter;
  readonly setGroupFilter: (next: UserGroupFilter) => void;
  readonly statusFilter: UserStatusFilter;
  readonly setStatusFilter: (next: UserStatusFilter) => void;
  readonly filteredUsers: readonly AdminUserView[];
}

function useUsersFilterState(users: AdminUserView[]): UsersFilterState {
  const locale = useAppLocale();
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserRoleFilter>("all");
  const [groupFilter, setGroupFilter] = useState<UserGroupFilter>(null);
  const [statusFilter, setStatusFilter] = useState<UserStatusFilter>("active");
  const filteredUsers = useMemo(
    () =>
      filterAdminUsers(
        users,
        {
          search,
          role: roleFilter,
          groupId: groupFilter,
          status: statusFilter,
        },
        locale,
      ),
    [search, roleFilter, groupFilter, statusFilter, users, locale],
  );
  return {
    search,
    setSearch,
    roleFilter,
    setRoleFilter,
    groupFilter,
    setGroupFilter,
    statusFilter,
    setStatusFilter,
    filteredUsers,
  };
}

function useUserEditDialog(groups: AdminGroupView[]) {
  const [editingUser, setEditingUser] = useState<AdminUserView | null>(null);
  const [showDialog, setShowDialog] = useState(false);
  const [form, setForm] = useState<UserFormData>(() => emptyForm(groups));
  const { activeGroups, groupOptions } = useUserFormGroups(groups, form.groupId);

  return {
    editingUser,
    showDialog,
    form,
    setForm,
    activeGroups,
    groupOptions,
    closeDialog: () => setShowDialog(false),
    openAdd: () => {
      setEditingUser(null);
      setForm(emptyForm(groups));
      setShowDialog(true);
    },
    openEdit: (user: AdminUserView) => {
      setEditingUser(user);
      setForm(formFromUser(user));
      setShowDialog(true);
    },
  };
}

// The trigger element is stashed so the confirm dialog can restore focus to the
// row button it replaced; it is written on click only, never read while rendering.
// The dialog stays mounted while the request is pending and closes only on
// settle, so the admin sees one in-flight delete instead of a re-armed form.
function useUserDeletion(deleteUser: (userId: string, onSettled: () => void) => void) {
  const [deleteTarget, setDeleteTarget] = useState<AdminUserView | null>(null);
  const deleteTriggerRef = useRef<HTMLElement | null>(null);

  return {
    deleteTarget,
    deleteTriggerRef,
    cancelDelete: () => setDeleteTarget(null),
    openDelete: (user: AdminUserView, trigger: HTMLButtonElement) => {
      deleteTriggerRef.current = trigger;
      setDeleteTarget(user);
    },
    handleDelete: () => {
      if (!deleteTarget) return;
      deleteUser(deleteTarget.id, () => setDeleteTarget(null));
    },
  };
}

function useUserDeactivation(
  mutation: ReturnType<typeof useUserMutations>["deactivateUserMut"],
): UserDeactivation {
  const t = useTranslations("adminCore");
  const [target, setTarget] = useState<AdminUserView | null>(null);
  return {
    target,
    failure: mutationFailure(mutation.error, t("users.deactivateFailed")),
    request: (user) => {
      mutation.reset();
      setTarget(user);
    },
    cancel: () => setTarget(null),
    confirm: () => {
      if (!target) return;
      mutation.mutate({ userId: target.id }, { onSuccess: () => setTarget(null) });
    },
  };
}

export function useUsersTabState(
  users: AdminUserView[],
  groups: AdminGroupView[],
): UseUsersTabStateResult {
  const t = useTranslations("adminCore");
  const dialog = useUserEditDialog(groups);
  const filters = useUsersFilterState(users);
  const { saveUserMut, deleteUserMut, deactivateUserMut, activateUserMut } = useUserMutations(
    dialog.closeDialog,
  );
  const [pendingGroupChange, setPendingGroupChange] = useState<ReturnType<
    typeof toAdminUserInput
  > | null>(null);
  const deletion = useUserDeletion((userId, onSettled) =>
    deleteUserMut.mutate({ userId }, { onSettled }),
  );
  const deactivation = useUserDeactivation(deactivateUserMut);
  const isSaving = saveUserMut.isPending;

  return {
    ...dialog,
    ...deletion,
    filters,
    showGroupChangeConfirm: pendingGroupChange !== null,
    isSaving,
    canSave: canSaveUser(dialog.form, isSaving),
    deactivatePending: deactivateUserMut.isPending,
    activatePending: activateUserMut.isPending,
    deletePending: deleteUserMut.isPending,
    handleSave: () => {
      try {
        const input = toAdminUserInput(
          dialog.form,
          dialog.editingUser?.id,
          dialog.editingUser?.isActive ?? true,
        );
        if (changesUserGroup(dialog.editingUser, dialog.form)) {
          setPendingGroupChange(input);
          return;
        }
        saveUserMut.mutate(input);
      } catch (error) {
        if (!(error instanceof MissingUserGroupError)) throw error;
        toast.error(t("users.missingGroupError"));
      }
    },
    confirmGroupChange: () => {
      if (pendingGroupChange === null) return;
      const input = pendingGroupChange;
      setPendingGroupChange(null);
      saveUserMut.mutate(input);
    },
    cancelGroupChange: () => setPendingGroupChange(null),
    deactivation,
    activateUser: (user: AdminUserView) => activateUserMut.mutate({ userId: user.id }),
  };
}
