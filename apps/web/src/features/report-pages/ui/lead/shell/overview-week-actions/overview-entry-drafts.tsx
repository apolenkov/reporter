import { GrowingTextarea } from "@weeklyreport/ui/components/ui/growing-textarea";
import {
  type JSX,
  type ReactNode,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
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
  const previous = memory.read(key);
  const draft: Draft = {
    ...createOverviewComposerState(editor, target, null),
    mode: "create",
    contextual: true,
    batch: input.batch,
    previousBatch:
      previous?.mode === "create"
        ? [...(previous.previousBatch ?? []), ...(previous.batch ?? [])]
        : undefined,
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

// A lost response may hide a successful write. Match only this attempt's
// confirmed rows, consuming one occurrence for each saved identity.
function remainingLines(
  draft: OverviewItemDialogState | null,
  ready: Ready | undefined,
  lines: readonly string[],
) {
  if (draft?.mode !== "create" || !draft.previousBatch || !ready) return lines;
  const ids = new Set(draft.previousBatch);
  const rest = [...lines];
  const accepted = ready.section.items.filter((item) => item.stableId && ids.has(item.stableId));
  for (const item of accepted) {
    const index = rest.indexOf(item.text.trim());
    if (index !== -1) rest.splice(index, 1);
  }
  return rest;
}

function sameBatch(draft: OverviewItemDialogState | null, text: string) {
  return draft?.mode === "create" && draft.batch && draft.draftStore.getSnapshot().text === text;
}

function retryBatch(ready: Ready) {
  const recovery = ready.saveRecovery;
  if (recovery?.phase === "ambiguous") ready.retrySameAttempt?.(recovery.token);
}

function pasteAction(controller: Controller, memory: Memory) {
  const { reportId, pasteLines } = controller.guided;
  const ready = controller.readyEditor?.draft;
  const recovery = ready?.saveRecovery;
  return (target: Target, text: string, lines: readonly string[]) => {
    const draft = memory.read(entryKey(reportId, target));
    if (recovery && sameBatch(draft, text)) {
      retryBatch(ready);
      return;
    }
    writeEntry(memory, controller, { target, text });
    if (recovery || !controller.canStartAction) return;
    const rest = remainingLines(draft, ready, lines);
    if (rest.length === 0) {
      memory.write(entryKey(reportId, target), null);
      return;
    }
    void pasteLines(target, rest, {
      rawCount: text.split("\n").length - (lines.length - rest.length),
      prepared: (batch) => {
        writeEntry(memory, controller, { target, text, batch });
      },
    });
  };
}

function submit(target: Target) {
  const key = `entry:${target.unitKind}:${target.unitId}:${target.source}`;
  const selector = `[data-overview-focus="${CSS.escape(key)}"]`;
  document.querySelector<HTMLTextAreaElement>(selector)?.form?.requestSubmit();
}

interface WaitingEntry {
  readonly target: Target;
  readonly text: string;
  submit: boolean;
}

function canResume({ unitKind, unitId, source }: Target) {
  const key = `add:${unitKind}:${unitId}${source === "next" ? ":next" : ""}`;
  const field = document.querySelector(`textarea[data-overview-focus="${CSS.escape(key)}"]`);
  return field && (document.activeElement === field || document.activeElement === document.body);
}

function useWaiting(reportId: string) {
  const pending = useRef(new Map<string, WaitingEntry>());
  const remember = (target: Target, text: string) => {
    const key = entryKey(reportId, target);
    if (text) pending.current.set(key, { target, text, submit: false });
    else pending.current.delete(key);
  };
  const enter = (target: Target) => {
    const next = pending.current.get(entryKey(reportId, target));
    if (next) next.submit = true;
    return Boolean(next);
  };
  return { pending, enter, remember };
}

// The waiting text itself counts as unsaved input, so only a save or an open
// form holds it back.
function isHeldBack(controller: Controller): boolean {
  const { canEdit, writeFormOpen, readyEditor } = controller;
  return !canEdit || writeFormOpen || Boolean(readyEditor?.draft.saveRecovery);
}

function useEntryActions(controller: Controller, memory: Memory) {
  const { reportId } = controller.guided;
  const ready = controller.readyEditor?.draft;
  const canOpen = !ready?.saveRecovery && controller.canStartAction;
  const current = (target: Target) => memory.read(entryKey(reportId, target));
  const read = (target: Target) => readEntry(current(target), ready);
  const { pending, enter, remember } = useWaiting(reportId);
  const edit = (target: Target, text: string, composing = false) => {
    const single = !composing && !text.includes("\n");
    const opened = single && canOpen && text && controller.dialog.addItem(target, text);
    // Typed while an earlier save runs: the text waits here and opens after it.
    remember(target, single && !opened ? text : "");
    writeEntry(memory, controller, { target, text: opened ? "" : text });
  };
  const resume = (target: Target) => {
    const next = pending.current.get(entryKey(reportId, target));
    if (!next || isHeldBack(controller) || read(target).value !== next.text) return;
    if (!controller.dialog.addItem(target, next.text)) return;
    remember(target, "");
    writeEntry(memory, controller, { target, text: "" });
    if (next.submit) requestAnimationFrame(submit.bind(null, target));
  };
  useLayoutEffect(() => {
    const next = Array.from(pending.current.values()).find(({ target }) => canResume(target));
    if (next) resume(next.target);
  });
  return { read, edit, enter, resume, paste: pasteAction(controller, memory) };
}

interface EntryProps {
  readonly controller: Controller;
  readonly draft: Draft;
  readonly memory: Memory;
  readonly restored: boolean;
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

function restoreEntryFocus(focus: string) {
  const active = document.activeElement;
  if (active !== document.body && !active?.hasAttribute("data-overview-retry")) return;
  document
    .querySelector<HTMLTextAreaElement>(`textarea[data-overview-focus="${CSS.escape(focus)}"]`)
    ?.focus();
}

function EntryIssue({ controller, draft, memory, restored }: EntryProps) {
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
      if (!restored) requestAnimationFrame(restoreEntryFocus.bind(null, focus));
      return;
    }
    if (recovering) return;
    const id = `unsaved:${focus}`;
    onReasonDraft(id, { label: t("overview.unsavedUpdate", { text }), overviewFocus: focus });
    return () => {
      onReasonDraft(id, null);
    };
  }, [clear, focus, onReasonDraft, recovering, restored, saved, t, text]);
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
  const [restored] = useState(() => new WeakSet(entries.values()));
  const reportId = controller.guided.reportId;
  return (
    <OverviewEntryContext.Provider value={useEntryActions(controller, memory)}>
      {Array.from(entries, ([key, draft]) =>
        draft.mode === "create" && key === entryKey(reportId, draft.target) ? (
          <EntryIssue
            restored={restored.has(draft)}
            key={key}
            draft={draft}
            controller={controller}
            memory={memory}
          />
        ) : null,
      )}
      {children}
    </OverviewEntryContext.Provider>
  );
}
