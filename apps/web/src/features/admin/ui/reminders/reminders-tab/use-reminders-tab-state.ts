"use client";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";

import type { AppLocale } from "../../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../i18n/provider";
import { useUrlFilters } from "../../../../../shared/lib/navigation/use-url-filters";
import { toReminderPolicyInput } from "../../../model/admin-types/admin";
import type { AdminReminderPolicyView } from "../../../model/admin-types/admin-types";
import {
  emptyPolicyForm,
  type PolicyFormState,
  policyToForm,
} from "../../../model/admin-types/reminders-form-state";
import {
  describeRecipient,
  formatPolicyTiming,
} from "../../../model/admin-types/reminders-tab-format";
import {
  toggledPayload,
  useReminderPolicyMutations,
} from "../../../model/admin-types/reminders-tab-mutations";

// The inline editor is mutually exclusive: add renders above the list, while
// edit replaces one card in place.
export type RemindersEditor =
  | { readonly mode: "closed" }
  | { readonly mode: "add" }
  | { readonly mode: "edit"; readonly id: string };

interface SearchWords {
  readonly locale: AppLocale;
  readonly t: AppTranslator<"adminOps">;
}

function filterPolicies(
  policies: readonly AdminReminderPolicyView[],
  normalizedSearch: string,
  { locale, t }: SearchWords,
): readonly AdminReminderPolicyView[] {
  if (!normalizedSearch) return policies;
  return policies.filter((p) =>
    [
      formatPolicyTiming(p, locale),
      describeRecipient(p.audience, locale),
      p.active ? t("reminders.searchTokens.active") : t("reminders.searchTokens.disabled"),
    ]
      .join(" ")
      .toLowerCase()
      .includes(normalizedSearch),
  );
}

function policyPayload(form: PolicyFormState, editor: RemindersEditor) {
  return toReminderPolicyInput(
    {
      kind: form.kind,
      offsetMinutes: form.offsetMinutes,
      timezone: form.timezone,
      audience: form.audience,
      active: form.active,
      validFromIso: form.validFromIso,
      validUntilIso: form.foreverChecked ? null : form.validUntilIso,
    },
    editor.mode === "edit" ? editor.id : undefined,
  );
}

// One reason explains why Save is blocked; null means the draft is valid.
// The same copy feeds the footer hint and the defensive handleSave toast.
function useValidityReason(form: PolicyFormState, offsetValid: boolean): string | null {
  const t = useTranslations("adminOps");
  return useMemo((): string | null => {
    if (!offsetValid) return t("reminders.form.errorOffset");
    // A clearable date input yields an empty string; it must block Save even
    // when the forever checkbox or an absent end date would otherwise pass.
    if (form.validFromIso === "") return t("reminders.form.errorStartRequired");
    if (form.foreverChecked || form.validUntilIso === null) return null;
    if (form.validUntilIso === "") return t("reminders.form.errorEndRequired");
    // ISO date strings compare lexicographically; the window is inclusive.
    return form.validUntilIso < form.validFromIso ? t("reminders.form.errorEndBeforeStart") : null;
  }, [form.foreverChecked, form.validFromIso, form.validUntilIso, offsetValid, t]);
}

type EditorState = Pick<
  RemindersTabState,
  | "editor"
  | "form"
  | "setForm"
  | "validityValid"
  | "validityReason"
  | "setOffsetValid"
  | "closeEditor"
  | "handleNewReminder"
  | "handleEditReminder"
>;

type ListState = Pick<
  RemindersTabState,
  | "search"
  | "setSearch"
  | "pendingDelete"
  | "deleteTriggerRef"
  | "openDelete"
  | "closeDelete"
  | "busyIds"
  | "setBusyIds"
  | "now"
  | "filteredPolicies"
>;

function useEditorDraft(policies: readonly AdminReminderPolicyView[], defaultTimezone: string) {
  const [editor, setEditor] = useState<RemindersEditor>(() =>
    policies.length === 0 ? { mode: "add" } : { mode: "closed" },
  );
  const [form, setForm] = useState<PolicyFormState>(() => emptyPolicyForm(defaultTimezone));
  // Offset magnitude validity reported up from the form; an empty/malformed
  // keystroke keeps the raw text and blocks Save until a valid value is entered.
  const [offsetValid, setOffsetValid] = useState(true);
  return { editor, setEditor, form, setForm, offsetValid, setOffsetValid };
}

function useReminderEditor(
  policies: readonly AdminReminderPolicyView[],
  defaultTimezone: string,
): EditorState {
  const draft = useEditorDraft(policies, defaultTimezone);
  const { editor, setEditor, form, setForm, offsetValid, setOffsetValid } = draft;
  const validityReason = useValidityReason(form, offsetValid);
  const open = (next: RemindersEditor, values: PolicyFormState) => {
    setForm(values);
    setOffsetValid(true);
    setEditor(next);
  };
  const shown = { editor, form, setForm, setOffsetValid };
  return {
    ...shown,
    validityValid: validityReason === null,
    validityReason,
    closeEditor: () => {
      open({ mode: "closed" }, emptyPolicyForm(defaultTimezone));
    },
    handleNewReminder: () => {
      if (editor.mode === "add") return;
      open({ mode: "add" }, emptyPolicyForm(defaultTimezone));
    },
    handleEditReminder: (policy) => {
      open({ mode: "edit", id: policy.id }, policyToForm(policy));
    },
  };
}

function useDeleteTarget() {
  const [pendingDelete, setPendingDelete] = useState<AdminReminderPolicyView | null>(null);
  const deleteTriggerRef = useRef<HTMLElement | null>(null);
  return {
    pendingDelete,
    deleteTriggerRef,
    openDelete: (policy: AdminReminderPolicyView, trigger?: HTMLButtonElement) => {
      deleteTriggerRef.current = trigger ?? null;
      setPendingDelete(policy);
    },
    closeDelete: () => {
      setPendingDelete(null);
    },
  };
}

function useRemindersListState(policies: readonly AdminReminderPolicyView[]): ListState {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
  const url = useUrlFilters([{ name: "search", param: "remindersSearch", fallback: "" }]);
  const search = url.values.search;
  const setSearch = (next: string): void => {
    url.setFilter("search", next);
  };
  const deletion = useDeleteTarget();
  // Ids of reminders whose own save/remove is in flight — so each mutation
  // disables only that row's controls, not the whole list. A set, not a
  // single id: overlapping row toggles must not free a row that is still
  // pending nor clear a sibling's busy state on settle.
  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(() => new Set<string>());
  // Captured per render: a mount-only memo would keep showing a fireAt that
  // already passed as "upcoming" for as long as the tab stays open.
  const now = new Date();

  const normalizedSearch = search.trim().toLowerCase();
  const filteredPolicies = useMemo(
    () => filterPolicies(policies, normalizedSearch, { locale, t }),
    [normalizedSearch, policies, locale, t],
  );

  return { search, setSearch, ...deletion, busyIds, setBusyIds, now, filteredPolicies };
}

interface RemindersTabState {
  readonly isSaving: boolean;
  readonly handleNewReminder: () => void;
  readonly handleEditReminder: (policy: AdminReminderPolicyView) => void;
  readonly handleSave: () => void;
  readonly handleToggleActive: (policy: AdminReminderPolicyView) => void;
  readonly handleConfirmRemove: () => void;
  readonly search: string;
  readonly setSearch: (next: string) => void;
  readonly pendingDelete: AdminReminderPolicyView | null;
  readonly deleteTriggerRef: RefObject<HTMLElement | null>;
  readonly openDelete: (policy: AdminReminderPolicyView, trigger?: HTMLButtonElement) => void;
  readonly closeDelete: () => void;
  readonly busyIds: ReadonlySet<string>;
  readonly setBusyIds: Dispatch<SetStateAction<ReadonlySet<string>>>;
  readonly now: Date;
  readonly filteredPolicies: readonly AdminReminderPolicyView[];
  readonly editor: RemindersEditor;
  readonly form: PolicyFormState;
  readonly setForm: Dispatch<SetStateAction<PolicyFormState>>;
  readonly validityValid: boolean;
  readonly validityReason: string | null;
  readonly setOffsetValid: Dispatch<SetStateAction<boolean>>;
  readonly closeEditor: () => void;
}

type PolicyMutations = ReturnType<typeof useReminderPolicyMutations>;

function markBusy(listState: ListState, policyId: string): void {
  listState.setBusyIds((previous) => new Set(previous).add(policyId));
}

function usePolicyMutations(listState: ListState): PolicyMutations {
  return useReminderPolicyMutations((policyId) => {
    listState.setBusyIds((previous) => {
      const next = new Set(previous);
      next.delete(policyId);
      return next;
    });
  });
}

function useEditorSave(editorState: EditorState, editorSaveMut: PolicyMutations["editorSaveMut"]) {
  const t = useTranslations("adminOps");
  return () => {
    // Defensive gate behind the disabled button: surfaces the same reason
    // the footer hint shows instead of a generic validity message.
    const reason = editorState.validityReason;
    if (reason !== null) {
      toast.error(reason);
      return;
    }
    const wasEditing = editorState.editor.mode === "edit";
    editorSaveMut.mutate(policyPayload(editorState.form, editorState.editor), {
      onSuccess: () => {
        toast.success(wasEditing ? t("reminders.toasts.updated") : t("reminders.toasts.created"));
        editorState.closeEditor();
      },
    });
  };
}

function useRowActions(listState: ListState, { toggleMut, removeMut }: PolicyMutations) {
  const t = useTranslations("adminOps");
  return {
    handleToggleActive: (policy: AdminReminderPolicyView) => {
      markBusy(listState, policy.id);
      toggleMut.mutate(toggledPayload(policy), {
        onSuccess: () => toast.success(t("reminders.toasts.updated")),
      });
    },
    handleConfirmRemove: () => {
      const target = listState.pendingDelete;
      if (!target) return;
      markBusy(listState, target.id);
      removeMut.mutate({ id: target.id });
      listState.closeDelete();
    },
  };
}

export function useRemindersTabState(
  policies: readonly AdminReminderPolicyView[],
  defaultTimezone: string,
): RemindersTabState {
  const editorState = useReminderEditor(policies, defaultTimezone);
  const listState = useRemindersListState(policies);
  const mutations = usePolicyMutations(listState);
  const { isPending } = mutations.editorSaveMut;
  const handleSave = useEditorSave(editorState, mutations.editorSaveMut);

  return {
    ...editorState,
    ...listState,
    ...useRowActions(listState, mutations),
    isSaving: isPending,
    handleNewReminder: () => {
      if (!isPending) editorState.handleNewReminder();
    },
    handleEditReminder: (policy: AdminReminderPolicyView) => {
      if (!isPending) editorState.handleEditReminder(policy);
    },
    handleSave,
  };
}
