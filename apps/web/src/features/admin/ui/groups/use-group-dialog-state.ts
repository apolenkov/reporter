"use client";

import { type Dispatch, type RefObject, type SetStateAction, useRef, useState } from "react";

import type { AdminGroupView } from "../../model/admin-types/admin-types";
import {
  EMPTY_GROUP_FORM,
  formFromGroup,
  type GroupFormData,
} from "../../model/admin-types/group-form";

export interface GroupDialogState {
  readonly editingGroup: AdminGroupView | null;
  readonly archiveTarget: AdminGroupView | null;
  readonly archiveTriggerRef: RefObject<HTMLElement | null>;
  readonly openArchive: (group: AdminGroupView, trigger?: HTMLButtonElement) => void;
  readonly closeArchive: () => void;
  readonly showDialog: boolean;
  readonly closeDialog: () => void;
  readonly form: GroupFormData;
  readonly setForm: Dispatch<SetStateAction<GroupFormData>>;
  readonly reloadKey: number;
  readonly applyFreshGroup: (group: AdminGroupView) => void;
  readonly openDialog: (group: AdminGroupView | null) => void;
}

function useArchiveTarget() {
  const [archiveTarget, setArchiveTarget] = useState<AdminGroupView | null>(null);
  const archiveTriggerRef = useRef<HTMLElement | null>(null);
  return {
    archiveTarget,
    archiveTriggerRef,
    openArchive: (group: AdminGroupView, trigger?: HTMLButtonElement) => {
      archiveTriggerRef.current = trigger ?? null;
      setArchiveTarget(group);
    },
    closeArchive: () => {
      setArchiveTarget(null);
    },
  };
}

export function useGroupDialogState(): GroupDialogState {
  const [editingGroup, setEditingGroup] = useState<AdminGroupView | null>(null);
  const archive = useArchiveTarget();
  const [showDialog, setShowDialog] = useState(false);
  const [form, setForm] = useState<GroupFormData>(EMPTY_GROUP_FORM);
  const [reloadKey, setReloadKey] = useState(0);

  // Add and Edit differ only by the group the form is seeded from.
  function openDialog(group: AdminGroupView | null) {
    setEditingGroup(group);
    setForm(group === null ? EMPTY_GROUP_FORM : formFromGroup(group));
    setShowDialog(true);
  }

  const closeDialog = () => {
    setShowDialog(false);
  };
  const applyFreshGroup = (group: AdminGroupView) => {
    setEditingGroup(group);
    setForm(formFromGroup(group));
    setReloadKey((key) => key + 1);
  };

  const dialog = { editingGroup, showDialog, closeDialog, openDialog };
  return { ...archive, ...dialog, form, setForm, reloadKey, applyFreshGroup };
}
