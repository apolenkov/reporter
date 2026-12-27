"use client";

import type { JSX, ReactNode, RefObject } from "react";

import { useTranslations } from "../../../../../../../i18n/provider";
import { UnsavedEditsPanel } from "../../../../../../report-sections";
import {
  EditorAvailabilityNotice,
  OverviewRefreshWarning,
} from "../../lead-editor-availability-notice";
import { OverviewItemDialogSurface } from "../../overview-input-provider/overview-item-dialog-surface";
import { RetainedRecordCopyRequest } from "../../retained-record-copy-form/retained-record-copy-request";
import type {
  AvailableEditor,
  OverviewControllerResult,
} from "../../use-open-work-register/use-overview-controller";
import {
  OverviewInputRecovery,
  type OverviewItemDialogState,
} from "../lead-status-overview-item-editor";

interface OverviewDialogSlice {
  readonly openLatest: (() => void) | undefined;
  readonly dialog: OverviewItemDialogState | null;
  readonly recoveryReason: string | null;
  readonly close: () => void;
  readonly dismissDetails: () => void;
  readonly restoreDetailsFocus: () => void;
  readonly requestCloseRef: RefObject<(() => void) | null>;
}

function itemEditorTitleKey(
  dialog: OverviewItemDialogState,
): "header.itemEditorEdit" | "header.itemEditorAddNext" | "header.itemEditorAddCurrent" {
  if (dialog.mode === "edit") return "header.itemEditorEdit";
  return dialog.week === "next" ? "header.itemEditorAddNext" : "header.itemEditorAddCurrent";
}

function OverviewNoticeBody({
  dialog,
  current,
  itemEditor,
}: {
  readonly dialog: OverviewDialogSlice;
  readonly current: OverviewItemDialogState;
  readonly itemEditor: ReactNode;
}) {
  return dialog.recoveryReason ? (
    <OverviewInputRecovery
      dialog={current}
      reason={dialog.recoveryReason}
      openLatest={dialog.openLatest}
      onCancel={dialog.close}
      requestCloseRef={dialog.requestCloseRef}
    />
  ) : (
    itemEditor
  );
}

function OverviewNoticeError({ error }: { readonly error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="text-sm text-[var(--color-destructive)]">
      {error}
    </p>
  );
}

function OverviewEditorNotices({
  dialog,
  error,
  itemEditor,
}: {
  readonly dialog: OverviewDialogSlice;
  readonly error: string | null;
  readonly itemEditor: ReactNode;
}) {
  const t = useTranslations("leadHeader");
  if (!dialog.dialog) return null;
  const nestedDetails = dialog.dialog.detailsOpen && !dialog.recoveryReason;
  return (
    <OverviewItemDialogSurface
      title={
        dialog.recoveryReason ? t("header.unsavedRecovery") : t(itemEditorTitleKey(dialog.dialog))
      }
      onCancel={nestedDetails ? dialog.dismissDetails : dialog.close}
      restoreFocus={nestedDetails ? dialog.restoreDetailsFocus : undefined}
      requestCloseRef={dialog.requestCloseRef}
    >
      <OverviewNoticeBody dialog={dialog} current={dialog.dialog} itemEditor={itemEditor} />
      <OverviewNoticeError error={error} />
    </OverviewItemDialogSurface>
  );
}

// The dialog opens here only when no record or inline slot hosts the editor.
function ActiveEditorNotices({ controller }: { readonly controller: OverviewControllerResult }) {
  const { dialog, itemSlot } = controller;
  const hosted = controller.activeRecord ?? (itemSlot && !dialog.dialog?.detailsOpen);
  if (hosted) return null;
  return (
    <OverviewEditorNotices
      dialog={dialog}
      error={dialog.recoveryReason ? null : dialog.error}
      itemEditor={controller.itemEditor}
    />
  );
}

export function OverviewStatusBanners({
  controller,
  editor,
  refreshError,
  onRefresh,
}: {
  readonly controller: OverviewControllerResult;
  readonly editor: AvailableEditor;
  readonly refreshError: boolean;
  readonly onRefresh: () => void;
}): JSX.Element {
  return (
    <>
      <EditorAvailabilityNotice editor={editor} />
      {editor.unsavedEdits && <UnsavedEditsPanel unsaved={editor.unsavedEdits} />}
      <OverviewRefreshWarning failed={refreshError} onRetry={onRefresh} />
      <RetainedRecordCopyRequest
        editor={controller.readyEditor}
        model={controller.model}
        pendingInput={controller.pendingInput}
        onOpen={controller.record.openCopy}
      />
      {controller.planPresentation.recovery}
      {controller.recordPresentation.recovery}
      <ActiveEditorNotices controller={controller} />
    </>
  );
}
