import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX, RefObject } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { CopyValueButton } from "../../../../../../shared/ui/row-actions/copy-value-button";
import {
  type DraftPatch,
  ItemInlineEditor,
  type KanbanItem,
  ownedStagesForProject,
  type StatusOverviewCreateTarget,
  type StatusOverviewEditTarget,
} from "../../../../../report-sections";
import { latestEditableRow } from "../overview-active-record/overview-editor-recovery";
import type { LeadFormEditorHandle } from "../use-lead-form-data/use-lead-form-editor";
import {
  type StageStartSave,
  useStageStartSave,
} from "../use-overview-verdict-writes/use-stage-start-save";
import {
  createOverviewComposerState,
  type OverviewItemDialogState,
} from "./lead-status-overview-item-state";

type ReadyEditor = Extract<LeadFormEditorHandle, { status: "ready" }>;

export { createOverviewComposerState, type OverviewItemDialogState };

interface BuildStatusOverviewItemPatchOptions {
  readonly nextItems: readonly KanbanItem[];
  readonly updatedItem: KanbanItem;
}

export function buildStatusOverviewItemPatch(
  target: StatusOverviewEditTarget,
  currentItems: readonly KanbanItem[],
  { nextItems, updatedItem }: BuildStatusOverviewItemPatchOptions,
): DraftPatch | null {
  const sourceItems = target.source === "current" ? currentItems : nextItems;
  if (!sourceItems.some((item) => item.id === target.recordId)) return null;
  return {
    kind: "week-items",
    week: target.source,
    items: sourceItems.map((item) => (item.id === target.recordId ? updatedItem : item)),
  };
}

interface BuildStatusOverviewCreatePatchOptions {
  readonly nextItems: readonly KanbanItem[];
  readonly createdItem: KanbanItem;
}

export function buildStatusOverviewCreatePatch(
  target: StatusOverviewCreateTarget,
  currentItems: readonly KanbanItem[],
  { nextItems, createdItem }: BuildStatusOverviewCreatePatchOptions,
): DraftPatch {
  const sourceItems = target.source === "current" ? currentItems : nextItems;
  return {
    kind: "week-items",
    week: target.source,
    items: [...sourceItems, createdItem],
  };
}

export function findEditableItem(
  editor: ReadyEditor,
  target: StatusOverviewEditTarget,
): KanbanItem | null {
  const items =
    target.source === "current"
      ? editor.view.viewModel.ownCurrentWeekItems
      : editor.view.viewModel.ownNextWeekItems;
  return items.find((item) => item.id === target.recordId) ?? null;
}

interface OverviewItemDialogProps {
  readonly editor: ReadyEditor;
  readonly dialog: OverviewItemDialogState;
  readonly onSave: (item: KanbanItem) => void;
  readonly onSaveAndAddAnother?: ((item: KanbanItem) => void) | undefined;
  readonly onCancel: () => void;
  readonly onWeekChange?: ((week: "current" | "next") => void) | undefined;
  readonly saveDisabled?: boolean | undefined;
  readonly requestCloseRef: RefObject<(() => void) | null>;
}

function itemEditorKey(dialog: OverviewItemDialogState): string {
  return dialog.mode === "edit"
    ? `edit:${dialog.week}:${dialog.target.recordId}`
    : `create:${dialog.week}:${dialog.target.unitKind}:${dialog.target.unitId}:${dialog.seq}`;
}

function createDefaults(dialog: OverviewItemDialogState) {
  const target = dialog.mode === "create" ? dialog.target : null;
  return {
    defaultProductId: target?.unitKind === "product" ? target.unitId : undefined,
    defaultActivityId: target?.unitKind === "activity" ? target.unitId : undefined,
  };
}

function itemDialogStateProps(dialog: OverviewItemDialogState, saveDisabled: boolean) {
  return {
    item: dialog.mode === "edit" ? dialog.item : null,
    draftStore: dialog.draftStore,
    discardBaseline:
      dialog.submission === null ? (dialog.detailsBaseline ?? dialog.openedWith) : undefined,
    hideNextStatus: dialog.detailsOpen,
    week: dialog.week,
    // C4929: while a submission exists the host drops every week change, so
    // the radios stay visible but honestly disabled instead of silently inert.
    weekChangeDisabled: dialog.submission !== null,
    confirmationOnly: (dialog.mode === "edit" && dialog.promotion != null) || saveDisabled,
  };
}

function itemEditorDataProps(editor: ReadyEditor) {
  const viewModel = editor.view.viewModel;
  return {
    products: viewModel.products,
    activities: viewModel.activityOptions,
    currentUserName: viewModel.currentUser.name,
    stagesForProduct: (productId: string) => ownedStagesForProject(editor.draft.section, productId),
    ownPeriodRanks: viewModel.ownPeriodRanks,
    risks: viewModel.ownRisks,
  };
}

// Keeps "add another" absent when the host offers none.
function savedThrough(save: StageStartSave, target: ((item: KanbanItem) => void) | undefined) {
  if (!target) return undefined;
  return (item: KanbanItem) => {
    save(item, target);
  };
}

function OverviewItemDialog(props: OverviewItemDialogProps) {
  const { editor, dialog, onSave, onSaveAndAddAnother, saveDisabled = false } = props;
  const createTarget = dialog.mode === "create" ? dialog.target : null;
  const { stageError, save } = useStageStartSave(editor, createTarget);
  return (
    <>
      {stageError ? <p role="alert">{stageError}</p> : null}
      <ItemInlineEditor
        key={itemEditorKey(dialog)}
        {...itemDialogStateProps(dialog, saveDisabled)}
        {...createDefaults(dialog)}
        {...itemEditorDataProps(editor)}
        saveDisabled={saveDisabled}
        onWeekChange={props.onWeekChange}
        showNextStep={dialog.surface === "record"}
        onSave={(item) => {
          save(item, onSave);
        }}
        onSaveAndAddAnother={savedThrough(save, onSaveAndAddAnother)}
        onCancel={props.onCancel}
        requestCloseRef={props.requestCloseRef}
      />
    </>
  );
}

export function OverviewEditorDialog({
  editor,
  dialog,
  isReadOnly,
  ...editorProps
}: Omit<OverviewItemDialogProps, "editor" | "dialog"> & {
  readonly editor: ReadyEditor | null;
  readonly dialog: OverviewItemDialogState | null;
  readonly isReadOnly: boolean;
}): JSX.Element | null {
  if (!editor || !dialog || isReadOnly) return null;
  if (dialog.generation !== editor.generation) return null;
  // saveDisabled locks only the editable fields (via confirmationOnly inside
  // the editor); Cancel stays reachable so a hung save never traps the lead.
  // Abandoning mid-flight restores nothing — a save in flight may still land.
  return <OverviewItemDialog editor={editor} dialog={dialog} {...editorProps} />;
}

function RecoveryActions({
  dialog,
  openLatest,
}: Pick<OverviewInputRecoveryProps, "dialog" | "openLatest">) {
  const t = useTranslations("leadPeriod");
  const shell = useTranslations("leadShell");
  const errors = useTranslations("leadErrors");
  const { text, nextStepText, pausedReason } = dialog.draftStore.getSnapshot();
  const copy = t("retainedDrafts.copyText");
  const copied = shell("unsavedEdits.copied");
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <CopyValueButton
        value={[text, nextStepText, pausedReason].filter(Boolean).join("\n")}
        ariaLabel={copy}
        copyLabel={copy}
        copiedLabel={copied}
        copiedAriaLabel={copied}
        failedMessage={t("retainedDrafts.copyFailed")}
      />
      {openLatest && (
        <Button type="button" onClick={openLatest}>
          {errors("overview.openLatest")}
        </Button>
      )}
    </div>
  );
}

interface OverviewInputRecoveryProps {
  readonly openLatest: (() => void) | undefined;
  readonly dialog: OverviewItemDialogState;
  readonly reason: string;
  readonly onCancel: () => void;
  readonly requestCloseRef: RefObject<(() => void) | null>;
}

export function OverviewInputRecovery(props: OverviewInputRecoveryProps): JSX.Element {
  const { openLatest, dialog, reason, onCancel, requestCloseRef } = props;
  const t = useTranslations("leadHeader");
  return (
    <section
      aria-label={t("header.unsavedRecovery")}
      className="max-w-3xl space-y-3 rounded-[var(--radius)] border border-[var(--color-border-strong)] p-4"
    >
      <p role="alert" className="text-sm text-[var(--color-foreground)]">
        {reason}
      </p>
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {t("header.unsavedRecoveryCopy")}
      </p>
      <RecoveryActions dialog={dialog} openLatest={openLatest} />
      <OverviewItemDialog
        editor={dialog.editorAtOpen}
        dialog={dialog}
        saveDisabled
        onSave={() => undefined}
        onCancel={onCancel}
        requestCloseRef={requestCloseRef}
      />
    </section>
  );
}

export function latestRevision(state: {
  readonly editor: ReadyEditor | null;
  readonly dialog: OverviewItemDialogState | null;
  readonly recoveryReason: string | null;
  readonly setDialog: (value: OverviewItemDialogState) => void;
  readonly setError: (value: null) => void;
  readonly resetAllAttempts: () => void;
}): (() => void) | undefined {
  const { editor, dialog, recoveryReason } = state;
  if (!editor || !recoveryReason || dialog?.mode !== "edit") return undefined;
  const latest = latestEditableRow(editor, dialog);
  if (!latest) return undefined;
  return () => {
    const { item, week } = latest;
    if (dialog.submission) editor.draft.abandonPersisted(dialog.submission.token);
    const target = { source: week, recordId: item.id };
    state.setDialog({
      ...createOverviewComposerState(editor, target, item),
      target,
      item,
      mode: "edit",
      surface: "record",
      detailsOpen: true,
    });
    state.setError(null);
    state.resetAllAttempts();
  };
}
