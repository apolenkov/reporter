"use client";

import { normalizeEmail } from "@weeklyreport/shared";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import { useTranslations } from "../../../../i18n/provider";
import { mutationFailure } from "../../../../shared/lib/errors/mutation-error-message";
import { isRecordChangedError } from "../../../../shared/lib/trpc/trpc";
import {
  type AdminUserFormInput,
  expectedUpdatedAtField,
  MissingUserGroupError,
} from "../../model/admin-form-inputs";
import { toAdminUserInput } from "../../model/admin-types/admin";
import type { AdminGroupView, AdminUserView } from "../../model/admin-types/admin-types";
import {
  type UsersFilterState,
  useUsersFilterState,
} from "../../model/timezone-options/use-users-filter-state";
import {
  emailProblem,
  emptyForm,
  formFromUser,
  type UserFormData,
} from "../../model/timezone-options/user-form";
import { useUserMutations } from "../../model/timezone-options/users-tab-mutations";
import {
  dialogActionsWithReset,
  useFreshAdminRecord,
} from "../entity-dialog/use-fresh-admin-record";
import { type UserDeactivation, useUserDeactivation, useUserDeletion } from "./use-user-removal";

interface UseUsersTabStateResult {
  duplicateEmail: boolean;
  filters: UsersFilterState;
  showGroupChangeConfirm: boolean;
  isSaving: boolean;
  saveFailure: string | undefined;
  canSave: boolean;
  reloadKey: number;
  recordChanged: boolean;
  showLatest: () => Promise<void>;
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

function changesUserGroup(editingUser: AdminUserView | null, form: UserFormData): boolean {
  return editingUser !== null && form.groupId !== editingUser.groupId;
}

function canSaveUser(form: UserFormData, isSaving: boolean): boolean {
  return (
    form.lastName.trim().length > 0 &&
    form.firstName.trim().length > 0 &&
    emailProblem(form.email) === null &&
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

// The edited user, the form filled from it and the groups that form may pick.
function useSeededUserForm(groups: AdminGroupView[]) {
  const [editingUser, setEditingUser] = useState<AdminUserView | null>(null);
  const [form, setForm] = useState<UserFormData>(() => emptyForm(groups));
  const formGroups = useUserFormGroups(groups, form.groupId);
  const seed = (user: AdminUserView | null) => {
    setEditingUser(user);
    setForm(user === null ? emptyForm(groups) : formFromUser(user));
  };
  return { seed, fields: { editingUser, form, setForm, ...formGroups } };
}

interface UserDialog {
  readonly editingUser: AdminUserView | null;
  readonly showDialog: boolean;
  readonly form: UserFormData;
  readonly setForm: Dispatch<SetStateAction<UserFormData>>;
  readonly reloadKey: number;
  readonly activeGroups: AdminGroupView[];
  readonly groupOptions: AdminGroupView[];
  readonly closeDialog: () => void;
  readonly applyFreshUser: (user: AdminUserView) => void;
  readonly openAdd: () => void;
  readonly openEdit: (user: AdminUserView) => void;
}

function useUserEditDialog(groups: AdminGroupView[]): UserDialog {
  const { seed, fields } = useSeededUserForm(groups);
  const [showDialog, setShowDialog] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const open = (user: AdminUserView | null) => {
    seed(user);
    setShowDialog(true);
  };

  return {
    ...fields,
    showDialog,
    reloadKey,
    closeDialog: () => {
      setShowDialog(false);
    },
    applyFreshUser: (user: AdminUserView) => {
      seed(user);
      setReloadKey((key) => key + 1);
    },
    openAdd: () => {
      open(null);
    },
    openEdit: (user: AdminUserView) => {
      open(user);
    },
  };
}

type UserMutations = ReturnType<typeof useUserMutations>;

function userInput({ form, editingUser }: UserDialog) {
  return toAdminUserInput(form, editingUser?.id, {
    isActive: editingUser?.isActive ?? true,
    expectedUpdatedAt: editingUser?.updatedAt,
  });
}

type UserInput = ReturnType<typeof toAdminUserInput>;

interface SaveAttempt {
  readonly dialog: UserDialog;
  readonly ask: (input: UserInput) => void;
  readonly send: (input: UserInput) => void;
}

// A change of group asks for confirmation before anything is sent.
function attemptSave({ dialog, ask, send }: SaveAttempt, missingGroupMessage: string): void {
  try {
    const input = userInput(dialog);
    if (changesUserGroup(dialog.editingUser, dialog.form)) {
      ask(input);
      return;
    }
    send(input);
  } catch (error) {
    if (!(error instanceof MissingUserGroupError)) throw error;
    toast.error(missingGroupMessage);
  }
}

function useUserSave(dialog: UserDialog, saveUserMut: UserMutations["saveUserMut"]) {
  const t = useTranslations("adminCore");
  const [pendingGroupChange, setPendingGroupChange] = useState<UserInput | null>(null);
  const send = (input: UserInput) => {
    saveUserMut.mutate(input);
  };

  return {
    showGroupChangeConfirm: pendingGroupChange !== null,
    handleSave: () => {
      attemptSave({ dialog, ask: setPendingGroupChange, send }, t("users.missingGroupError"));
    },
    confirmGroupChange: () => {
      if (pendingGroupChange === null) return;
      setPendingGroupChange(null);
      send(pendingGroupChange);
    },
    cancelGroupChange: () => {
      setPendingGroupChange(null);
    },
  };
}

function useUserSaveState(dialog: UserDialog, saveUserMut: UserMutations["saveUserMut"]) {
  const t = useTranslations("adminCore");
  const save = useUserSave(dialog, saveUserMut);
  const resetSave = () => {
    saveUserMut.reset();
  };
  const showLatest = useFreshAdminRecord({
    select: (snapshot) => snapshot.users,
    recordId: dialog.editingUser?.id,
    applyFresh: dialog.applyFreshUser,
    resetSave,
  });
  const isSaving = saveUserMut.isPending;
  return {
    ...dialogActionsWithReset(dialog, resetSave),
    ...save,
    isSaving,
    saveFailure: mutationFailure(saveUserMut.error, t("shell.saveFailed")),
    canSave: canSaveUser(dialog.form, isSaving),
    recordChanged: isRecordChangedError(saveUserMut.error),
    showLatest,
  };
}

function matchesEmail(users: AdminUserView[], dialog: UserDialog): boolean {
  const email = normalizeEmail(dialog.form.email);
  return (
    email !== "" &&
    users.some((row) => row.id !== dialog.editingUser?.id && normalizeEmail(row.email) === email)
  );
}

export function useUsersTabState(
  users: AdminUserView[],
  groups: AdminGroupView[],
): UseUsersTabStateResult {
  const dialog = useUserEditDialog(groups);
  const filters = useUsersFilterState(users, groups);
  const { saveUserMut, deleteUserMut, deactivateUserMut, activateUserMut } = useUserMutations(
    dialog.closeDialog,
  );
  const deletion = useUserDeletion((userId, onSettled) => {
    deleteUserMut.mutate({ userId }, { onSettled });
  });
  const deactivation = useUserDeactivation(deactivateUserMut);
  const saving = useUserSaveState(dialog, saveUserMut);

  return {
    ...dialog,
    ...saving,
    duplicateEmail: matchesEmail(users, dialog),
    ...deletion,
    filters,
    deactivatePending: deactivateUserMut.isPending,
    activatePending: activateUserMut.isPending,
    deletePending: deleteUserMut.isPending,
    deactivation,
    activateUser: (user: AdminUserView) => {
      activateUserMut.mutate({ userId: user.id, ...expectedUpdatedAtField(user.updatedAt) });
    },
  };
}
