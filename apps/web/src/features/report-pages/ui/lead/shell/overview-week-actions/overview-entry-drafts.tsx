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
  input: { target: Target; text: string },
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
    target,
  };
  draft.draftStore.setters.setText(text);
  memory.write(key, draft);
  return draft;
}

function entryActions(controller: Controller, memory: Memory) {
  const { reportId, pasteLines } = controller.guided;
  const read = (target: Target) =>
    memory.read(entryKey(reportId, target))?.draftStore.getSnapshot().text ?? "";
  const edit = (target: Target, text: string) => {
    if (text && controller.canStartAction && controller.dialog.addItem(target, text)) {
      memory.write(entryKey(reportId, target), null);
    } else writeEntry(memory, controller, { target, text });
  };
  const paste = (target: Target, text: string, lines: readonly string[]) => {
    const existing = read(target);
    const raw = existing ? `${existing}\n${text}` : text;
    const draft = writeEntry(memory, controller, { target, text: raw });
    if (!draft || !controller.canStartAction || existing) return;
    void pasteLines(target, lines, text.split(/\r\n|\r|\n/u).length).then((saved) => {
      // A late response cannot clear text entered since the request began.
      if (saved)
        memory.write(entryKey(reportId, target), (current) => (current === draft ? null : current));
    });
  };
  return { read, edit, paste, blocked: !controller.canStartAction };
}

interface EntryProps {
  readonly controller: Controller;
  readonly draft: Draft;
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
function EntryIssue({ controller, draft, clear }: EntryProps) {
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
