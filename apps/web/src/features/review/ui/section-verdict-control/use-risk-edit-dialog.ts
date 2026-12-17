import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import { useRef, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useDialogFocus } from "../../../../shared/hooks/dialogs/use-dialog-focus";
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
    readonly handleKeyDown: (e: React.KeyboardEvent) => void;
    readonly requestClose: () => void;
    readonly discardDialog: ReactNode;
  };

// The prose fields are exposed verbatim; only the error-routing entry points
// stay internal to the save path.
function toFieldView({
  setFieldErrors,
  focusFirstInvalid,
  ...view
}: RiskEditFields): RiskEditFieldsView {
  return view;
}

// Parent/stage state is exposed under the dialog's handler names; the setters
// the save path drives directly stay internal.
function toParentStageView({
  setParentAndStages,
  setSeverity,
  handleStageChange,
  setParentError,
  setStageError,
  effectiveStageNames,
  selectedActivity,
  ...view
}: RiskEditParentStage): RiskEditParentStageView {
  return {
    ...view,
    onParentChange: setParentAndStages,
    onSeveritySelect: setSeverity,
    onStageChange: handleStageChange,
  };
}

export function useRiskEditDialog(args: UseRiskEditDialogArgs): RiskEditDialogState {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  const { risk, products, onSave, onCancel } = args;
  const isCreate = risk === null;
  // A finished risk stays finished: its details may be reworded, not removed.
  const detailsOptional =
    args.unfinishedAllowed === true && (risk === null || !hasCompleteRiskDetails(risk));

  const fields = useRiskEditFields({
    initialText: risk?.text ?? "",
    initialImpact: risk?.impact,
    initialMitigation: risk?.mitigation,
  });

  const parentStage = useRiskEditParentStage({ ...args, isCreate });

  const dialogSurfaceRef = useRef<HTMLDivElement>(null);
  const snapshot = JSON.stringify([
    fields.text,
    fields.impact,
    fields.mitigation,
    parentStage.parent,
    parentStage.stageNames,
    parentStage.severity,
  ]);
  const [baseline] = useState(snapshot);
  const { requestClose, discardDialog } = useDiscardGuard(
    snapshot !== baseline,
    onCancel,
    args.isPending,
  );

  function handleSave() {
    saveRisk({
      fields,
      parentStage,
      products,
      risk,
      onSave,
      dialogSurfaceRef,
      idPrefix: args.idPrefix,
      detailsOptional,
      locale,
    });
  }

  // Escape + focus trap via the shared primitive; the surface autofocuses its
  // first field, and the primitive restores focus to the opener on close.
  useDialogFocus({
    open: true,
    onClose: requestClose,
    containerRef: dialogSurfaceRef,
  });

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSave();
    }
  }

  return {
    dialogSurfaceRef,
    headerVerb: isCreate ? t("review.riskDialog.headerAdd") : t("review.riskDialog.headerEdit"),
    detailsOptional,
    ...toFieldView(fields),
    ...toParentStageView(parentStage),
    handleSave,
    handleKeyDown,
    requestClose,
    discardDialog,
  };
}
