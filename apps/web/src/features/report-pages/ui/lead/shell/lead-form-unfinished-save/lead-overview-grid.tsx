import type { ComponentProps, RefObject } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import {
  OverviewRecordContext,
  StatusOverview,
  type StatusOverviewItem,
} from "../../../../../report-sections";
import type { OverviewItemDialogState } from "../lead-section-preview-auth/lead-status-overview-item-editor";
import { overviewItemActions } from "../overview-placement-confirmation/overview-plan-presentation";
import type { ReadyEditor } from "../use-open-work-register/use-overview-controller";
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
  readonly activeRecord: React.ContextType<typeof OverviewRecordContext>["active"];
  readonly onReasonDraft: NonNullable<
    React.ContextType<typeof OverviewRecordContext>["onReasonDraft"]
  >;
  readonly deleteUnitRecord: NonNullable<
    React.ContextType<typeof OverviewRecordContext>["deleteRecord"]
  >;
  readonly move: NonNullable<GridProps["onMoveItem"]>;
  readonly editItemText: NonNullable<GridProps["onEditItemText"]>;
  readonly onPasteLines?: GridProps["onPasteLines"];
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
  canEdit: boolean,
  onVerdict: GridProps["onVerdict"],
  blockedMessage: string,
): GridProps["onVerdict"] {
  if (canStartAction) return onVerdict;
  if (canEdit) return () => Promise.resolve(blockedMessage);
  return undefined;
}

export function OverviewGrid(controller: OverviewGridProps): JSX.Element {
  const t = useTranslations("leadShell");
  const { readyEditor, model, itemSlot, dialog, plan, verdict, detailsHref, canStartAction } =
    controller;
  return (
    <OverviewRecordContext.Provider
      value={{
        active: controller.activeRecord,
        onReasonDraft: controller.onReasonDraft,
        deleteRecord: controller.canStartAction ? controller.deleteUnitRecord : undefined,
        editRecord: controller.canStartAction ? controller.record?.openEdit : undefined,
        submitted: readyEditor?.view.isSubmitted === true,
      }}
    >
      <StatusOverview
        variant="week-page"
        editable={controller.canEdit}
        hidePreviousColumn={controller.hidePreviousColumn}
        hideStepsList={controller.hideStepsList}
        model={model}
        lineage={controller.lineage}
        ownedStageStartsForProduct={controller.ownedStageStartsForProduct}
        health={controller.health}
        editorSlot={itemSlot ?? controller.planPresentation.slot}
        recordSlot={controller.recordPresentation.slot}
        {...overviewItemActions(canStartAction, dialog, plan)}
        onEditItemText={canStartAction ? controller.editItemText : undefined}
        planActionsBlocked={controller.canEdit && !canStartAction}
        onAddItem={itemSlot?.mode === "create" || canStartAction ? dialog.addItem : undefined}
        onPasteLines={canStartAction ? controller.onPasteLines : undefined}
        pasteStatusByKey={controller.pasteStatusByKey}
        keptNextStableIds={controller.keptNextStableIds}
        {...overviewDirectActions(canStartAction, dialog, verdict)}
        onVerdict={overviewOnVerdict(
          canStartAction,
          controller.canEdit,
          verdict.onVerdict,
          t("grid.blockedVerdict"),
        )}
        onMoveItem={canStartAction ? controller.move : undefined}
        detailsHref={detailsHref}
        activityFieldsEditable={controller.canEdit}
        onActivityFieldsChange={controller.onActivityFieldsChange}
        onActivityFieldsPendingChange={controller.onActivityFieldsPendingChange}
      />
    </OverviewRecordContext.Provider>
  );
}
