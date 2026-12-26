import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import {
  type JSX,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useSyncExternalStore,
} from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import {
  OverviewEntryContext,
  type StatusOverviewCreateTarget as Target,
  weekEntryTextsKey,
} from "../../../../../report-sections";
import {
  createOverviewComposerState,
  type OverviewItemDialogState,
} from "../lead-section-preview-auth/lead-status-overview-item-editor";
import {
  type EntryMemory as Memory,
  useEntryMemory,
} from "../overview-input-provider/overview-input-provider";
import type { OverviewControllerResult as Controller } from "../use-open-work-register/use-overview-controller";

type Draft = Extract<OverviewItemDialogState, { mode: "create" }>;
function entryKey(reportId: string, target: Target) {
  return `${reportId}:entry:${weekEntryTextsKey(target.unitKind, target.unitId, target.source)}`;
}

// A quick entry is a normal item draft, scoped separately from the open composer.
function writeEntry(
  memory: Memory,
  controller: Controller,
  input: { target: Target; text: string; batch?: Draft["batch"] },
) {
  const { target, text } = input;
  const key = entryKey(controller.guided.reportId, target);
  if (!text) {
    memory.write(key, null);
    return;
  }
  const editor = controller.readyEditor;
  if (!editor) return;
  const draft: Draft = {
    ...createOverviewComposerState(editor, target, null),
    mode: "create",
    contextual: true,
    batch: input.batch,
    target,
  };
  draft.draftStore.setters.setText(text);
  memory.write(key, draft);
}

type Ready = NonNullable<Controller["readyEditor"]>["draft"];

function readEntry(draft: OverviewItemDialogState | null, ready: Ready | undefined) {
  const value = draft?.draftStore.getSnapshot().text ?? "";
  if (draft?.mode !== "create" || !draft.batch || !ready) return { value, busy: false };
  const { saveRecovery, autosave } = ready;
  const busy = saveRecovery
    ? saveRecovery.pendingTransports > 0
    : autosave.isInFlight || autosave.state === "pending";
  return { value, busy };
}

function entryActions(controller: Controller, memory: Memory) {
  const { reportId, pasteLines } = controller.guided;
  const ready = controller.readyEditor?.draft;
  const recovery = ready?.saveRecovery;
  const current = (target: Target) => memory.read(entryKey(reportId, target));
  const read = (target: Target) => readEntry(current(target), ready);
  const edit = (target: Target, text: string, composing = false) => {
    const single = !composing && !text.includes("\n") && controller.canStartAction && !recovery;
    const opened = single && text && controller.dialog.addItem(target, text);
    writeEntry(memory, controller, { target, text: opened ? "" : text });
  };
  const paste = (target: Target, text: string, lines: readonly string[]) => {
    const draft = current(target);
    if (recovery && draft?.mode === "create" && draft.batch && read(target).value === text) {
      if (recovery.phase === "ambiguous") ready.retrySameAttempt?.(recovery.token);
      return;
    }
    writeEntry(memory, controller, { target, text });
    if (recovery || !controller.canStartAction) return;
    void pasteLines(target, lines, {
      rawCount: text.split("\n").length,
      prepared: (batch) => {
        writeEntry(memory, controller, { target, text, batch });
      },
    });
  };
  return { read, edit, paste };
}

interface EntryProps {
  readonly controller: Controller;
  readonly draft: Draft;
  readonly memory: Memory;
}
function hasField(controller: Controller, { unitKind, unitId }: Target) {
  const unit = controller.model.units.find((u) => u.kind === unitKind && u.id === unitId);
  return (
    controller.canEdit &&
    unit &&
    !unit.historical &&
    (unitKind !== "product" || controller.ownedStageStartsForProduct?.(unitId).length)
  );
}
function batchSaved(draft: Draft, ready: Ready | undefined) {
  if (!draft.batch || !ready?.autosave.currentPayloadMatchesSavedBaseline) return false;
  const ids = new Set(ready.section.items.map((item) => item.stableId));
  return draft.batch.every((id) => ids.has(id));
}

function EntryIssue({ controller, draft, memory }: EntryProps) {
  const t = useTranslations("leadErrors");
  const key = entryKey(controller.guided.reportId, draft.target);
  const clear = useCallback(() => {
    memory.write(key, (value) => (value === draft ? null : value));
  }, [memory, key, draft]);
  const { onReasonDraft, readyEditor } = controller;
  const { unitKind, unitId, source } = draft.target;
  const text = draft.draftStore.getSnapshot().text;
  const focus = `add:${unitKind}:${unitId}${source === "next" ? ":next" : ""}`;
  const recovering = Boolean(readyEditor?.draft.saveRecovery);
  const saved = batchSaved(draft, readyEditor?.draft);
  useLayoutEffect(() => {
    if (saved) {
      clear();
      document
        .querySelector<HTMLTextAreaElement>(`textarea[data-overview-focus="${CSS.escape(focus)}"]`)
        ?.focus();
      return;
    }
    if (recovering) return;
    const id = `unsaved:${focus}`;
    onReasonDraft(id, { label: t("overview.unsavedUpdate", { text }), overviewFocus: focus });
    return () => {
      onReasonDraft(id, null);
    };
  }, [clear, focus, onReasonDraft, recovering, saved, t, text]);
  if (hasField(controller, draft.target)) return null;
  return <MissingField text={text} clear={clear} />;
}

function MissingField({ text, clear }: { readonly text: string; readonly clear: () => void }) {
  const t = useTranslations("leadErrors");
  return (
    <label>
      {t("overview.recoveryUnitUnavailable")}
      <GrowingTextarea
        value={text}
        onChange={(event) => {
          if (!event.target.value) clear();
        }}
      />
    </label>
  );
}

export function OverviewEntryDrafts({
  controller,
  children,
}: {
  readonly controller: Controller;
  readonly children: ReactNode;
}): JSX.Element {
  const memory = useEntryMemory();
  const entries = useSyncExternalStore(memory.subscribe, memory.snapshot, memory.snapshot);
  const reportId = controller.guided.reportId;
  return (
    <OverviewEntryContext.Provider value={entryActions(controller, memory)}>
      {Array.from(entries, ([key, draft]) =>
        draft.mode === "create" && key === entryKey(reportId, draft.target) ? (
          <EntryIssue key={key} draft={draft} controller={controller} memory={memory} />
        ) : null,
      )}
      {children}
    </OverviewEntryContext.Provider>
  );
}
