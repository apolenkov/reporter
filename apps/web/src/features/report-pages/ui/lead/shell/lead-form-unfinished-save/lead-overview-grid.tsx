import type { ComponentProps, RefObject } from "react";
import type { JSX } from "react";
import { useEffect } from "react";

import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { revealAndFocus } from "../../../../../../shared/ui/feedback/reveal-and-focus";
import {
  type LeadSubmitReadiness,
  OverviewRecordContext,
  StatusOverview,
  type StatusOverviewItem,
} from "../../../../../report-sections";
import { unitStatusEditor } from "../../chrome/lead-form-toolbar-layout/unit-status-editor";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { overviewItemActions } from "../overview-placement-confirmation/overview-plan-presentation";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
import { visibleUnitRecords } from "./visible-unit-records";
interface OverviewDialogSlice {
  readonly dialog: OverviewItemDialogState | null;
  readonly recoveryReason: string | null;
  readonly close: () => void;
  readonly requestCloseRef: RefObject<(() => void) | null>;
  readonly moveItem: (
    item: StatusOverviewItem,
    target: "current" | "next",
    focusKey?: string,
  ) => void;
  readonly confirmItem: (item: StatusOverviewItem) => void;
  readonly setItemStatus: NonNullable<ComponentProps<typeof StatusOverview>["onSetStatus"]>;
  readonly setItemStages: NonNullable<ComponentProps<typeof StatusOverview>["onSetStages"]>;
}

type OverviewVerdictSlice = Pick<
  ComponentProps<typeof StatusOverview>,
  "onVerdict" | "onConfirmAll" | "pendingReviewCount" | "onAddRecord"
>;

function overviewDirectActions(
  enabled: boolean,
  dialog: OverviewDialogSlice,
  verdict: OverviewVerdictSlice,
) {
  return enabled
    ? {
        onAddRecord: verdict.onAddRecord,
        onMoveItem: dialog.moveItem,
        onConfirmItem: dialog.confirmItem,
        onSetStatus: dialog.setItemStatus,
        onSetStages: dialog.setItemStages,
        onVerdict: verdict.onVerdict,
        onConfirmAll: verdict.onConfirmAll,
        pendingReviewCount: verdict.pendingReviewCount,
      }
    : {};
}

type GridProps = ComponentProps<typeof StatusOverview>;
interface OverviewGridProps {
  readonly readiness: LeadSubmitReadiness;
  readonly activeRecord: React.ContextType<typeof OverviewRecordContext>["active"];
  readonly onReasonDraft: NonNullable<
    React.ContextType<typeof OverviewRecordContext>["onReasonDraft"]
  >;
  readonly deleteUnitRecord: NonNullable<
    React.ContextType<typeof OverviewRecordContext>["deleteRecord"]
  >;
  readonly move: NonNullable<GridProps["onMoveItem"]>;
  readonly editItemText: NonNullable<GridProps["onEditItemText"]>;
  readonly pasteStatusByKey?: GridProps["pasteStatusByKey"];
  readonly keptNextStableIds?: GridProps["keptNextStableIds"];
  readonly hidePreviousColumn?: boolean | undefined;
  readonly hideStepsList?: boolean | undefined;
  readonly canStartAction: boolean;
  readonly canEdit: boolean;
  readonly readyEditor: ReadyEditor | null;
  readonly ownedStageStartsForProduct: GridProps["ownedStageStartsForProduct"];
  readonly lineage: GridProps["lineage"];
  readonly model: GridProps["model"];
  readonly health: GridProps["health"];
  readonly itemSlot: GridProps["editorSlot"];
  readonly planPresentation: { slot: GridProps["editorSlot"] };
  readonly recordPresentation: { slot: GridProps["recordSlot"] };
  readonly dialog: OverviewDialogSlice &
    Parameters<typeof overviewItemActions>[1] & {
      addItem: NonNullable<GridProps["onAddItem"]>;
    };
  readonly plan: Parameters<typeof overviewItemActions>[2];
  readonly record?: {
    readonly openEdit?: (kind: "risk" | "decision", stableId: string) => void;
  };
  readonly verdict: OverviewVerdictSlice;
  readonly onActivityFieldsChange: GridProps["onActivityFieldsChange"];
  readonly onActivityFieldsPendingChange: GridProps["onActivityFieldsPendingChange"];
  readonly detailsHref: GridProps["detailsHref"];
}
function overviewOnVerdict(
  canStartAction: boolean,
  blocked: {
    readonly canEdit: boolean;
    readonly onVerdict: GridProps["onVerdict"];
    readonly message: string;
  },
): GridProps["onVerdict"] {
  if (canStartAction) return blocked.onVerdict;
  if (blocked.canEdit) return () => Promise.resolve(blocked.message);
  return undefined;
}

function onlyWhen<Value>(enabled: boolean, value: Value): Value | undefined {
  return enabled ? value : undefined;
}

// The order of the keys matters: later entries override the direct actions.
function overviewActionProps(controller: OverviewGridProps, blockedMessage: string) {
  const { canStartAction, canEdit, dialog, plan, verdict } = controller;
  return {
    ...overviewItemActions(canStartAction, dialog, plan),
    onEditItemText: onlyWhen(canStartAction, controller.editItemText),
    planActionsBlocked: canEdit && !canStartAction,
    onAddItem: onlyWhen(canEdit, dialog.addItem),
    ...overviewDirectActions(canStartAction, dialog, verdict),
    onVerdict: overviewOnVerdict(canStartAction, {
      canEdit,
      onVerdict: verdict.onVerdict,
      message: blockedMessage,
    }),
    onMoveItem: onlyWhen(canStartAction, controller.move),
  };
}

function recordContextValue(
  controller: OverviewGridProps,
): React.ContextType<typeof OverviewRecordContext> {
  return {
    statusEditor:
      controller.canStartAction && controller.readyEditor && controller.verdict.onAddRecord
        ? unitStatusEditor(controller.readyEditor, controller.verdict.onAddRecord)
        : undefined,
    blockingIssues: controller.readiness.blockingIssues,
    active: controller.activeRecord,
    onReasonDraft: controller.onReasonDraft,
    deleteRecord: onlyWhen(controller.canStartAction, controller.deleteUnitRecord),
    editRecord: onlyWhen(controller.canStartAction, controller.record?.openEdit),
    submitted: controller.readyEditor?.view.isSubmitted === true,
  };
}

function useLinkedRecord(ready: boolean) {
  useEffect(() => {
    if (!ready) return;
    const reveal = () => {
      const target = document.getElementById(window.location.hash.slice(1));
      if (!target?.matches('[id^="show-in-report:"],li[id^="review-record:"]')) return;
      revealAndFocus(target, { scope: target.closest("article") });
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => {
      window.removeEventListener("hashchange", reveal);
    };
  }, [ready]);
}

export function OverviewGrid(controller: OverviewGridProps): JSX.Element {
  useLinkedRecord(controller.readyEditor !== null);
  const t = useTranslations("leadShell");
  const locale = useAppLocale();
  const { model, itemSlot, detailsHref } = controller;
  return (
    <OverviewRecordContext.Provider value={recordContextValue(controller)}>
      <StatusOverview
        variant="week-page"
        editable={controller.canEdit}
        hidePreviousColumn={controller.hidePreviousColumn}
        hideStepsList={controller.hideStepsList}
        model={visibleUnitRecords(model, controller.readyEditor?.view.viewModel, locale)}
        lineage={controller.lineage}
        ownedStageStartsForProduct={controller.ownedStageStartsForProduct}
        health={controller.health}
        editorSlot={itemSlot ?? controller.planPresentation.slot}
        recordSlot={controller.recordPresentation.slot}
        {...overviewActionProps(controller, t("grid.blockedVerdict"))}
        pasteStatusByKey={controller.pasteStatusByKey}
        keptNextStableIds={controller.keptNextStableIds}
        detailsHref={detailsHref}
        activityFieldsEditable={controller.canEdit}
        onActivityFieldsChange={controller.onActivityFieldsChange}
        onActivityFieldsPendingChange={controller.onActivityFieldsPendingChange}
      />
    </OverviewRecordContext.Provider>
  );
}
