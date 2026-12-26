import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import { type JSX, type ReactNode, useEffect, useSyncExternalStore } from "react";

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
    return null;
  }
  const editor = controller.readyEditor;
  if (!editor) return null;
  const draft: Draft = {
    ...createOverviewComposerState(editor, target, null),
    mode: "create",
    contextual: true,
    batch: input.batch,
    target,
  };
  draft.draftStore.setters.setText(text);
  memory.write(key, draft);
  return draft;
}

function keepBatch(previous: OverviewItemDialogState | null, text: string) {
  if (previous?.mode !== "create" || !previous.batch) return undefined;
  const sent = previous.draftStore.getSnapshot().text.slice(0, previous.batch.length);
  return text.startsWith(sent) ? previous.batch : undefined;
}

function entryActions(controller: Controller, memory: Memory) {
  const { reportId, pasteLines } = controller.guided;
  const current = (target: Target) => memory.read(entryKey(reportId, target));
  const read = (target: Target) => current(target)?.draftStore.getSnapshot().text ?? "";
  const edit = (target: Target, text: string, composing = false) => {
    const batch = keepBatch(current(target), text);
    const single = !composing && !text.includes("\n") && controller.canStartAction;
    const opened = single && text && controller.dialog.addItem(target, text);
    writeEntry(memory, controller, { target, text: opened ? "" : text, batch });
  };
  const paste = (target: Target, text: string, lines: readonly string[]) => {
    writeEntry(memory, controller, { target, text });
    if (!controller.canStartAction) return;
    const count = text.split(/\r\n|\r|\n/u).length;
    void pasteLines(target, lines, {
      rawCount: count,
      prepared: (ids) => {
        writeEntry(memory, controller, { target, text, batch: { ids, length: text.length } });
      },
    });
  };
  return { read, edit, paste };
}

interface EntryProps {
  readonly controller: Controller;
  readonly draft: Draft;
  readonly memory: Memory;
  readonly clear: () => void;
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
function useConfirmedBatch({ controller, draft, memory }: EntryProps) {
  const ready = controller.readyEditor?.draft;
  useEffect(() => {
    if (!draft.batch || !ready?.autosave.currentPayloadMatchesSavedBaseline) return;
    const saved = new Set(ready.section.items.map((item) => item.stableId));
    if (!draft.batch.ids.every((id) => saved.has(id))) return;
    const key = entryKey(controller.guided.reportId, draft.target);
    if (memory.read(key) !== draft) return;
    const text = draft.draftStore.getSnapshot().text.slice(draft.batch.length);
    writeEntry(memory, controller, { target: draft.target, text });
  }, [controller, draft, memory, ready]);
}

function EntryIssue(props: EntryProps) {
  useConfirmedBatch(props);
  const { controller, draft, clear } = props;
  const t = useTranslations("leadErrors");
  const { onReasonDraft, readyEditor } = controller;
  const { unitKind, unitId, source } = draft.target;
  const text = draft.draftStore.getSnapshot().text;
  const focus = `add:${unitKind}:${unitId}${source === "next" ? ":next" : ""}`;
  const recovering = Boolean(readyEditor?.draft.saveRecovery);
  useEffect(() => {
    if (recovering) return;
    const id = `unsaved:${focus}`;
    onReasonDraft(id, { label: t("overview.unsavedUpdate", { text }), overviewFocus: focus });
    return () => {
      onReasonDraft(id, null);
    };
  }, [focus, onReasonDraft, recovering, t, text]);
  if (hasField(controller, draft.target)) return null;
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
          <EntryIssue
            key={key}
            draft={draft}
            memory={memory}
            controller={controller}
            clear={() => {
              memory.write(key, null);
            }}
          />
        ) : null,
      )}
      {children}
    </OverviewEntryContext.Provider>
  );
}
