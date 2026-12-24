import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import { useRef, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useDiscardGuard } from "../../../../shared/ui/dialogs/use-discard-guard";
import type {
  ParentActivityOption,
  Product,
  RecordParent,
  RiskEntry,
} from "../../../report-sections";
import { hasCompleteRiskDetails } from "../../../report-sections";
import type { RiskSeverity } from "../review-acknowledge-bar/risk-edit-dialog-helpers";
import type { RiskEditFields, RiskEditParentStage } from "../risk-edit-dialog/risk-edit-save";
import { saveRisk } from "../risk-edit-dialog/risk-edit-save";
import { useRiskEditFields } from "./use-risk-edit-fields";
import { useRiskEditParentStage } from "./use-risk-edit-parent-stage";

interface UseRiskEditDialogArgs {
  // Dialog-scoped prefix for the form ids (see RiskEditDialogContent).
  readonly idPrefix: string;
  readonly risk: RiskEntry | null;
  readonly products: readonly Product[];
  readonly activities: readonly ParentActivityOption[];
  readonly onSave: (next: RiskEntry & { impact: string; mitigation: string }) => void;
  readonly onCancel: () => void;
  readonly isPending?: boolean | undefined;
  readonly defaultProductId?: string | undefined;
  readonly defaultActivityId?: string | undefined;
  readonly initialStageNames?: readonly string[] | undefined;
  readonly initialSeverity?: RiskSeverity | undefined;
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
  readonly unfinishedAllowed?: boolean | undefined;
}

type RiskEditFieldsView = Omit<RiskEditFields, "setFieldErrors" | "focusFirstInvalid">;

type RiskEditParentStageView = Omit<
  RiskEditParentStage,
  | "setParentAndStages"
  | "setSeverity"
  | "handleStageChange"
  | "setParentError"
  | "setStageError"
  | "effectiveStageNames"
  | "selectedActivity"
> & {
  readonly onParentChange: (nextParent: RecordParent) => void;
  readonly onSeveritySelect: Dispatch<SetStateAction<RiskSeverity>>;
  readonly onStageChange: (nextStageNames: string[]) => void;
};

type RiskEditDialogState = RiskEditFieldsView &
  RiskEditParentStageView & {
    readonly dialogSurfaceRef: RefObject<HTMLDivElement | null>;
    readonly headerVerb: string;
    readonly detailsOptional: boolean;
    readonly handleSave: () => void;
    readonly requestClose: () => void;
    readonly discardDialog: ReactNode;
  };

// The prose fields are exposed verbatim; only the error-routing entry points
// stay internal to the save path.
function toFieldView(fields: RiskEditFields): RiskEditFieldsView {
  return {
    text: fields.text,
    onTextChange: fields.onTextChange,
    textError: fields.textError,
    textRef: fields.textRef,
    impact: fields.impact,
    onImpactChange: fields.onImpactChange,
    impactError: fields.impactError,
    impactRef: fields.impactRef,
    mitigation: fields.mitigation,
    onMitigationChange: fields.onMitigationChange,
    mitigationError: fields.mitigationError,
    mitigationRef: fields.mitigationRef,
  };
}

// Parent/stage state is exposed under the dialog's handler names; the setters
// the save path drives directly stay internal.
function toParentStageView(state: RiskEditParentStage): RiskEditParentStageView {
  return {
    preCheckedStages: state.preCheckedStages,
    availableStages: state.availableStages,
    isDeadEnd: state.isDeadEnd,
    parentName: state.parentName,
    severity: state.severity,
    parent: state.parent,
    stageNames: state.stageNames,
    parentError: state.parentError,
    stageError: state.stageError,
    isActivityParent: state.isActivityParent,
    onParentChange: state.setParentAndStages,
    onSeveritySelect: state.setSeverity,
    onStageChange: state.handleStageChange,
  };
}

// A finished risk stays finished: its details may be reworded, not removed.
function areDetailsOptional({ unfinishedAllowed, risk }: UseRiskEditDialogArgs): boolean {
  return unfinishedAllowed === true && (risk === null || !hasCompleteRiskDetails(risk));
}

function useRiskDiscardGuard(
  args: UseRiskEditDialogArgs,
  fields: RiskEditFields,
  parentStage: RiskEditParentStage,
) {
  const snapshot = JSON.stringify([
    fields.text,
    fields.impact,
    fields.mitigation,
    parentStage.parent,
    parentStage.stageNames,
    parentStage.severity,
  ]);
  const [baseline] = useState(snapshot);
  return useDiscardGuard(snapshot !== baseline, args.onCancel, args.isPending);
}

export function useRiskEditDialog(args: UseRiskEditDialogArgs): RiskEditDialogState {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  const { risk, products, onSave, idPrefix } = args;
  const isCreate = risk === null;
  const detailsOptional = areDetailsOptional(args);
  const fields = useRiskEditFields({
    initialText: risk?.text ?? "",
    initialImpact: risk?.impact,
    initialMitigation: risk?.mitigation,
  });
  const parentStage = useRiskEditParentStage({ ...args, isCreate });
  const dialogSurfaceRef = useRef<HTMLDivElement>(null);
  const { requestClose, discardDialog } = useRiskDiscardGuard(args, fields, parentStage);
  const save = { fields, parentStage, products, risk, onSave, dialogSurfaceRef, idPrefix };

  return {
    dialogSurfaceRef,
    headerVerb: isCreate ? t("review.riskDialog.headerAdd") : t("review.riskDialog.headerEdit"),
    detailsOptional,
    ...toFieldView(fields),
    ...toParentStageView(parentStage),
    handleSave: () => {
      saveRisk({ ...save, detailsOptional, locale });
    },
    requestClose,
    discardDialog,
  };
}
