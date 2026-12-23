"use client";

import type { RefObject } from "react";
import { useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { mutationFailure } from "../../../../shared/lib/errors/mutation-error-message";
import { isRecordChangedError } from "../../../../shared/lib/trpc/trpc";
import { expectedUpdatedAtField } from "../../model/admin-form-inputs";
import type { AdminUserView } from "../../model/admin-types/admin-types";
import type { useUserMutations } from "../../model/timezone-options/users-tab-mutations";

// State of the deactivation confirmation: it opens for one user, waits for the
// server and keeps the reason of a refusal, for example the last active admin.
export interface UserDeactivation {
  readonly target: AdminUserView | null;
  readonly failure: string | undefined;
  readonly triggerRef: RefObject<HTMLElement | null>;
  readonly request: (user: AdminUserView, trigger?: HTMLButtonElement) => void;
  readonly cancel: () => void;
  readonly confirm: () => void;
}

interface UserDeletion {
  readonly deleteTarget: AdminUserView | null;
  readonly deleteTriggerRef: RefObject<HTMLElement | null>;
  readonly cancelDelete: () => void;
  readonly openDelete: (user: AdminUserView, trigger: HTMLButtonElement) => void;
  readonly handleDelete: () => void;
}

// The trigger element is stashed so the confirm dialog can restore focus to the
// row button it replaced; it is written on click only, never read while rendering.
// The dialog stays mounted while the request is pending and closes only on
// settle, so the admin sees one in-flight delete instead of a re-armed form.
export function useUserDeletion(
  deleteUser: (userId: string, onSettled: () => void) => void,
): UserDeletion {
  const [deleteTarget, setDeleteTarget] = useState<AdminUserView | null>(null);
  const deleteTriggerRef = useRef<HTMLElement | null>(null);

  return {
    deleteTarget,
    deleteTriggerRef,
    cancelDelete: () => {
      setDeleteTarget(null);
    },
    openDelete: (user: AdminUserView, trigger: HTMLButtonElement) => {
      deleteTriggerRef.current = trigger;
      setDeleteTarget(user);
    },
    handleDelete: () => {
      if (!deleteTarget) return;
      deleteUser(deleteTarget.id, () => {
        setDeleteTarget(null);
      });
    },
  };
}

type DeactivateMutation = ReturnType<typeof useUserMutations>["deactivateUserMut"];

function sendDeactivation(
  mutation: DeactivateMutation,
  target: AdminUserView,
  close: () => void,
): void {
  mutation.mutate(
    { userId: target.id, ...expectedUpdatedAtField(target.updatedAt) },
    {
      onSuccess: () => {
        close();
      },
      // Retry would send the same old version; the refreshed row has the new one.
      onError: (error) => {
        if (isRecordChangedError(error)) close();
      },
    },
  );
}

export function useUserDeactivation(mutation: DeactivateMutation): UserDeactivation {
  const t = useTranslations("adminCore");
  const [target, setTarget] = useState<AdminUserView | null>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const cancel = () => {
    setTarget(null);
  };
  return {
    target,
    failure: mutationFailure(mutation.error, t("users.deactivateFailed")),
    triggerRef,
    request: (user, trigger) => {
      mutation.reset();
      triggerRef.current = trigger ?? null;
      setTarget(user);
    },
    cancel,
    confirm: () => {
      if (target) sendDeactivation(mutation, target, cancel);
    },
  };
}
