"use client";

import type { ReportSectionReadModel } from "@weeklyreport/shared";
import { type ComponentProps, type JSX, useEffect, useReducer, useRef } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { useEditableListDialog } from "../../../../../../shared/hooks/dialogs/use-editable-list-dialog";
import { ConfirmDeleteDialog } from "../../../../../../shared/ui/dialogs/confirm-delete-dialog";
import { ConfirmationDialog } from "../../../../../../shared/ui/dialogs/confirmation-dialog";
import { DecisionEditDialog, RequestReopenDialog } from "../../../../../period";
import type {
  DecisionEntry,
  LeadFormLoadedViewModel,
  RiskEntry,
  RiskPrefillRequest,
} from "../../../../../report-sections";
import {
  ItemEditDialog,
  type KanbanItem,
  ownedStagesForProject,
} from "../../../../../report-sections";
import type { QuickAddItem } from "../../../../../report-sections/client";
import { RiskEditDialog } from "../../../../../review";
import { SubmitConfirmDialogHost } from "../overview-completion-focus/submit-confirm-dialog";

export interface LeadFormDialogsQuickAdd {
  readonly quickAddItem: QuickAddItem | null;
  readonly onQuickAddSave: (item: KanbanItem) => void;
  readonly onQuickAddSaveAndAddAnother?: ((item: KanbanItem) => void) | undefined;
  readonly onQuickAddCancel: () => void;
  readonly risksAddSignal: number;
  readonly decisionsAddSignal: number;
  readonly riskPrefill: RiskPrefillRequest | null;
  readonly onRisksChange: (next: readonly RiskEntry[]) => void;
  readonly onDecisionsChange: (next: readonly DecisionEntry[]) => void;
}

export interface LeadFormDialogsWriteActions {
  readonly showSubmitConfirm: boolean;
  readonly cancelSubmit: () => void;
  readonly handleConfirmSubmit: () => void;
  readonly submitPending: boolean;
  readonly showReopenDialog: boolean;
  readonly reopenPending: boolean;
  readonly reopenError: string | null;
  readonly handleRequestReopen: (reason: string | undefined) => void;
  readonly closeReopenDialog: () => void;
  readonly showRevokeDialog: boolean;
  readonly revokePending: boolean;
  readonly revokeFailure: string | null;
  readonly confirmRevoke: () => void;
  readonly cancelRevoke: () => void;
  readonly pendingFillFrom: boolean;
  readonly fillFromPending: boolean;
  readonly confirmPendingFillFrom: () => void;
  readonly cancelPendingFillFrom: () => void;
}

type StagesForProduct = ComponentProps<typeof ItemEditDialog>["stagesForProduct"];

/** Signal cursors owned by the non-lazy host so clicks survive chunk loading. */
export interface LeadFormDialogsSignalCursors {
  readonly risks: { current: number };
  readonly decisions: { current: number };
  readonly riskPrefill: { current: number };
}

interface LeadFormDialogsProps {
  readonly viewModel: LeadFormLoadedViewModel;
  readonly quickAdd: LeadFormDialogsQuickAdd;
  readonly writeActions: LeadFormDialogsWriteActions;
  // Same count that feeds submit coercion — warning and coercion cannot disagree.
  readonly unsetOwnStageCount: number;
  readonly promotions?:
    readonly { id: string; label: string; kind: "product" | "activity" | "stage" }[] | undefined;
  readonly draftSection: ReportSectionReadModel;
  readonly isSlidesMode: boolean;
  readonly signalCursors?: LeadFormDialogsSignalCursors | undefined;
}

// Current and Next share this form-level host in both public views. Overview
// sections own the support dialogs; Slides mounts their form-level counterparts.
function QuickAddItemDialog({
  viewModel,
  quickAdd,
  draftSection,
}: {
  readonly viewModel: LeadFormLoadedViewModel;
  readonly quickAdd: LeadFormDialogsQuickAdd;
  readonly draftSection: ReportSectionReadModel;
}) {
  const stagesForProduct: StagesForProduct = (productId) =>
    ownedStagesForProject(draftSection, productId);
  const { activityOptions, currentUser, ownPeriodRanks, products, risks } = viewModel;
  return (
    <ItemEditDialog
      key={`quick-add-${quickAdd.quickAddItem?.seq ?? 0}`}
      open={quickAdd.quickAddItem !== null}
      item={null}
      products={products}
      activities={activityOptions}
      week={quickAdd.quickAddItem?.week ?? "current"}
      currentUserName={currentUser.name}
      defaultProductId={products[0]?.id}
      stagesForProduct={stagesForProduct}
      ownPeriodRanks={ownPeriodRanks}
      risks={risks}
      onSave={quickAdd.onQuickAddSave}
      onSaveAndAddAnother={quickAdd.onQuickAddSaveAndAddAnother}
      onCancel={quickAdd.onQuickAddCancel}
    />
  );
}

function SlidesQuickAddRiskDialog({
  viewModel,
  quickAdd,
  draftSection,
  signalCursors,
}: {
  readonly viewModel: LeadFormLoadedViewModel;
  readonly quickAdd: LeadFormDialogsQuickAdd;
  readonly draftSection: ReportSectionReadModel;
  readonly signalCursors?: LeadFormDialogsSignalCursors | undefined;
}) {
  const dialog = useEditableListDialog<RiskEntry>({
    readOnly: viewModel.isReadOnly,
    addSignal: quickAdd.risksAddSignal,
    seedProductId: viewModel.products[0]?.id,
    handledSignalRef: signalCursors?.risks,
  });
  const { openCreate } = dialog;
  const localLastPrefillSignal = useRef(quickAdd.riskPrefill?.signal ?? 0);
  const lastPrefillSignal = signalCursors?.riskPrefill ?? localLastPrefillSignal;
  const [activePrefill, setActivePrefill] = useReducer(
    (_current: RiskPrefillRequest | null, next: RiskPrefillRequest | null) => next,
    null,
  );

  useEffect(() => {
    const prefill = quickAdd.riskPrefill;
    if (!prefill || prefill.signal <= lastPrefillSignal.current) return;
    lastPrefillSignal.current = prefill.signal;
    if (viewModel.isReadOnly) return;
    setActivePrefill(prefill);
    openCreate({
      ...(prefill.productId ? { productId: prefill.productId } : {}),
      ...(prefill.activityId ? { activityId: prefill.activityId } : {}),
    });
  }, [lastPrefillSignal, quickAdd.riskPrefill, openCreate, viewModel.isReadOnly]);

  const close = () => {
    setActivePrefill(null);
    dialog.close();
  };
  const state = dialog.dialogState;
  const createState = state.open && state.mode === "create" ? state : null;

  return (
    <RiskEditDialog
      key={dialog.dialogKey}
      open={state.open}
      risk={null}
      unfinishedAllowed
      products={viewModel.products}
      activities={viewModel.activityOptions}
      defaultProductId={createState?.seedProductId}
      defaultActivityId={createState?.seedActivityId}
      initialStageNames={activePrefill?.stageNames}
      initialSeverity={activePrefill?.severity}
      stagesForProduct={(productId) => ownedStagesForProject(draftSection, productId)}
      onSave={(saved) => {
        quickAdd.onRisksChange([...viewModel.ownRisks, saved]);
        close();
      }}
      onCancel={close}
    />
  );
}

function SlidesQuickAddDecisionDialog({
  viewModel,
  quickAdd,
  draftSection,
  signalCursors,
}: {
  readonly viewModel: LeadFormLoadedViewModel;
  readonly quickAdd: LeadFormDialogsQuickAdd;
  readonly draftSection: ReportSectionReadModel;
  readonly signalCursors?: LeadFormDialogsSignalCursors | undefined;
}) {
  const dialog = useEditableListDialog<DecisionEntry>({
    readOnly: viewModel.isReadOnly,
    addSignal: quickAdd.decisionsAddSignal,
    handledSignalRef: signalCursors?.decisions,
  });

  return (
    <DecisionEditDialog
      key={dialog.dialogKey}
      open={dialog.dialogState.open}
      decision={null}
      defaultOwner={viewModel.currentUser.name}
      stagesForProduct={(productId) => ownedStagesForProject(draftSection, productId)}
      products={viewModel.products}
      activities={viewModel.activityOptions}
      defaultProductId={viewModel.products[0]?.id}
      unfinishedAllowed
      onSave={(saved) => {
        quickAdd.onDecisionsChange([...viewModel.ownDecisions, saved]);
        dialog.close();
      }}
      onCancel={dialog.close}
    />
  );
}

function SlidesQuickAddDialogs({
  viewModel,
  quickAdd,
  draftSection,
  signalCursors,
}: {
  readonly viewModel: LeadFormLoadedViewModel;
  readonly quickAdd: LeadFormDialogsQuickAdd;
  readonly draftSection: ReportSectionReadModel;
  readonly signalCursors?: LeadFormDialogsSignalCursors | undefined;
}) {
  return (
    <>
      <SlidesQuickAddRiskDialog
        viewModel={viewModel}
        quickAdd={quickAdd}
        draftSection={draftSection}
        signalCursors={signalCursors}
      />
      <SlidesQuickAddDecisionDialog
        viewModel={viewModel}
        quickAdd={quickAdd}
        draftSection={draftSection}
        signalCursors={signalCursors}
      />
    </>
  );
}

export function LeadFormDialogs({
  viewModel,
  quickAdd,
  writeActions,
  unsetOwnStageCount,
  promotions,
  draftSection,
  isSlidesMode,
  signalCursors,
}: LeadFormDialogsProps): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <>
      <SubmitConfirmDialogHost
        viewModel={viewModel}
        writeActions={writeActions}
        unsetOwnStageCount={unsetOwnStageCount}
        promotions={promotions}
      />

      <QuickAddItemDialog viewModel={viewModel} quickAdd={quickAdd} draftSection={draftSection} />

      {isSlidesMode && (
        <SlidesQuickAddDialogs
          viewModel={viewModel}
          quickAdd={quickAdd}
          draftSection={draftSection}
          signalCursors={signalCursors}
        />
      )}

      <RequestReopenDialog
        open={writeActions.showReopenDialog}
        pending={writeActions.reopenPending}
        error={writeActions.reopenError}
        onConfirm={writeActions.handleRequestReopen}
        onCancel={writeActions.closeReopenDialog}
      />

      <ConfirmDeleteDialog
        open={writeActions.showRevokeDialog}
        title={t("dialogs.revokeTitle")}
        preview={viewModel.currentUser.name}
        subtitle={t("dialogs.revokeSubtitle")}
        consequence={t("dialogs.revokeConsequence")}
        confirmLabel={t("dialogs.revokeLabel")}
        showReversibility={false}
        pendingLabel={t("dialogs.revokePending")}
        isPending={writeActions.revokePending}
        failure={writeActions.revokeFailure ?? undefined}
        onConfirm={writeActions.confirmRevoke}
        onCancel={writeActions.cancelRevoke}
      />

      <ConfirmationDialog
        open={writeActions.pendingFillFrom}
        title={t("dialogs.overwriteTitle")}
        description={t("dialogs.overwriteDescription")}
        confirmLabel={t("dialogs.overwriteConfirm")}
        variant="destructive"
        isPending={writeActions.fillFromPending}
        onConfirm={writeActions.confirmPendingFillFrom}
        onClose={writeActions.cancelPendingFillFrom}
      />
    </>
  );
}
