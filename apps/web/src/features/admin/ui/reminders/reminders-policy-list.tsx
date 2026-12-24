"use client";

import type { JSX } from "react";

import type {
  AdminReminderPolicyView,
  AdminReminderView,
} from "../../model/admin-types/admin-types";
import type { PolicyFormState } from "../../model/admin-types/reminders-form-state";
import { PolicyForm } from "./policy-form";
import { PolicyRow } from "./policy-row";
import { RemindersEmptyState } from "./reminders-empty-state";
import type { RemindersEditor } from "./reminders-tab/use-reminders-tab-state";

// The add-form and the in-place edit-form are the same editor bound to the same
// draft, so both receive one prop bundle and differ only in `editing`.
interface PolicyEditorProps {
  readonly form: PolicyFormState;
  readonly isSaving: boolean;
  readonly validityValid: boolean;
  readonly onChange: (next: PolicyFormState | ((prev: PolicyFormState) => PolicyFormState)) => void;
  readonly onOffsetValidityChange: (valid: boolean) => void;
  readonly onCancel: () => void;
  readonly onSave: () => void;
}

interface RemindersPolicyListProps {
  readonly policies: readonly AdminReminderPolicyView[];
  readonly filteredPolicies: readonly AdminReminderPolicyView[];
  readonly derivedRulesByPolicyId: Readonly<Record<string, readonly AdminReminderView[]>>;
  readonly editor: RemindersEditor;
  readonly editorProps: PolicyEditorProps;
  readonly busyIds: ReadonlySet<string>;
  readonly now: Date;
  readonly timeZone: string;
  readonly onNewReminder: () => void;
  readonly onToggleActive: (policy: AdminReminderPolicyView) => void;
  readonly onEdit: (policy: AdminReminderPolicyView) => void;
  readonly onRemove: (policy: AdminReminderPolicyView, trigger?: HTMLButtonElement) => void;
}

function PolicyRows(props: RemindersPolicyListProps) {
  const { editor, busyIds, onToggleActive, onEdit, onRemove } = props;
  return props.filteredPolicies
    .filter((policy) => editor.mode !== "edit" || editor.id !== policy.id)
    .map((policy) => (
      <PolicyRow
        key={policy.id}
        policy={policy}
        derivedRules={props.derivedRulesByPolicyId[policy.id] ?? []}
        isBusy={busyIds.has(policy.id)}
        now={props.now}
        timeZone={props.timeZone}
        onToggleActive={() => {
          onToggleActive(policy);
        }}
        onEdit={() => {
          onEdit(policy);
        }}
        onRemove={(trigger) => {
          onRemove(policy, trigger);
        }}
      />
    ));
}

export function RemindersPolicyList(props: RemindersPolicyListProps): JSX.Element {
  const { policies, filteredPolicies, editor } = props;
  return (
    <div className="space-y-3">
      {filteredPolicies.length === 0 && (policies.length > 0 || editor.mode !== "add") && (
        <RemindersEmptyState hasNoPolicies={policies.length === 0} onCreate={props.onNewReminder} />
      )}

      {editor.mode === "edit" && <PolicyForm key={editor.id} editing {...props.editorProps} />}

      <PolicyRows {...props} />
    </div>
  );
}
