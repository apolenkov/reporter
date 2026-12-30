import { useEffect, useState } from "react";

import { isRecordChangedError } from "../../../../shared/lib/trpc/trpc";
import { type ChoiceProps, selectedLeadId, type StageChoice } from "./stage-choice";

interface Edit {
  readonly original: StageChoice;
  readonly checked: boolean;
  readonly userId: string;
  readonly conflict?: boolean;
}
export type SaveEdit = (edit: Edit) => Promise<void>;
type Changes = ReadonlyMap<string, Edit>;
interface Field extends ChoiceProps {
  /** Set while another administrator's change waits for a decision on this stage. */
  readonly dispute?: { readonly retry: () => void; readonly keep: () => void } | undefined;
}
interface Actions {
  readonly put: (next: Edit) => void;
  readonly drop: (id: string) => void;
  readonly retry: (next: Edit) => void;
}

function restoredReporter(choice: StageChoice, edit: Edit) {
  if (!edit.original.assignment) return edit.original.checked && edit.userId === "";
  return Boolean(choice.assignment) && edit.original.assignment.userId === edit.userId;
}

// Undoing a removal must not pin the old assignee across a refresh.
// Unchecking a disputed stage that is already free leaves nothing to save.
function revertedChoice(next: boolean, choice: StageChoice, edit?: Edit) {
  if (!edit) return false;
  if (edit.conflict) return !next && !choice.assignment;
  // A required draft may have no assignee yet. Only undo a new addition.
  if (!next) return !edit.original.checked;
  return restoredReporter(choice, edit);
}

// The pick is a draft. Only explicit confirmation adopts the refreshed
// assignment, including its new row id if another admin recreated the slot.
function editable(row: ChoiceProps, edit: Edit | undefined, actions: Actions): Field {
  const original = edit?.original ?? row.choice;
  const checked = edit?.checked ?? original.checked;
  const userId = edit?.userId ?? original.assignment?.userId ?? "";
  const conflict = edit?.conflict ?? false;
  return {
    ...row,
    choice: { ...row.choice, checked, selected: userId },
    onCheck: (next) => {
      if (revertedChoice(next, row.choice, edit)) actions.drop(original.id);
      else actions.put({ original, checked: next, userId, conflict });
    },
    onSelect: (next) => {
      actions.put({ original, checked: true, userId: next, conflict });
    },
    dispute: conflict
      ? {
          retry: () => {
            actions.retry({ original: row.choice, checked, userId });
          },
          keep: () => {
            actions.drop(original.id);
          },
        }
      : undefined,
  };
}

async function writeSlot(edit: Edit, save: SaveEdit, remaining: Map<string, Edit>) {
  const id = edit.original.id;
  try {
    await save(edit);
    remaining.delete(id);
  } catch (error) {
    // Keep a failed retry behind confirmation. Other slots are independent.
    if (isRecordChangedError(error)) remaining.set(id, { ...edit, conflict: true });
  }
}

async function persist(changes: Changes, save: SaveEdit, retry?: Edit) {
  const remaining = new Map(changes);
  const pending = retry ? [retry] : [...changes.values()].filter((edit) => !edit.conflict);
  for (const edit of pending) await writeSlot(edit, save, remaining);
  return remaining;
}

function updatedEdit(edit: Edit, { choice, leads }: ChoiceProps): Edit | undefined {
  if (!edit.checked) return edit.conflict && !choice.assignment ? undefined : edit;
  const userId = selectedLeadId({ ...choice, selected: edit.userId }, leads);
  return userId === edit.userId ? edit : { ...edit, userId };
}

function pendingChanges(changes: Changes, rows: readonly ChoiceProps[]) {
  const remaining = new Map(changes);
  for (const row of rows) {
    const id = row.choice.id;
    const edit = changes.get(id);
    const current = edit && updatedEdit(edit, row);
    if (current) remaining.set(id, current);
    else remaining.delete(id);
  }
  return remaining;
}

interface PhoneEdits {
  readonly fields: readonly Field[];
  readonly names: readonly string[];
  readonly disputed: readonly string[];
  readonly saving: boolean;
  readonly submit: () => void;
}

function missingLeads(fields: readonly Field[]) {
  return fields.flatMap(({ choice, leads }) =>
    choice.checked && !selectedLeadId(choice, leads) ? [choice.label] : [],
  );
}

function disputedStages(fields: readonly Field[]) {
  return fields.flatMap(({ choice, dispute }) => (dispute ? [choice.label] : []));
}

function editActions(
  pending: Changes,
  setChanges: (next: Changes) => void,
  retry: Actions["retry"],
): Actions {
  return {
    put: (edit) => {
      setChanges(new Map(pending).set(edit.original.id, edit));
    },
    drop: (id) => {
      setChanges(new Map([...pending].filter(([stage]) => stage !== id)));
    },
    retry,
  };
}

export function usePhoneEdits(
  rows: readonly ChoiceProps[],
  save: SaveEdit,
  close: () => void,
): PhoneEdits {
  const [changes, setChanges] = useState<Changes>(new Map());
  const [saving, setSaving] = useState(false);
  const pending = pendingChanges(changes, rows);
  const resolved = !saving && changes.size > 0 && pending.size === 0;
  useEffect(() => {
    if (resolved) close();
  }, [resolved, close]);
  async function submit(retry?: Edit) {
    setSaving(true);
    const remaining = await persist(pending, save, retry);
    setSaving(false);
    if (remaining.size === 0) close();
    else setChanges(remaining);
  }
  const actions = editActions(pending, setChanges, (edit) => void submit(edit));
  const fields = rows.map((row) => editable(row, pending.get(row.choice.id), actions));
  return {
    fields,
    names: missingLeads(fields),
    disputed: disputedStages(fields),
    saving,
    submit: () => void submit(),
  };
}
