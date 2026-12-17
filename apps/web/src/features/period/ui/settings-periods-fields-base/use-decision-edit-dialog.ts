import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import { useRef, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useDialogFocus } from "../../../../shared/hooks/dialogs/use-dialog-focus";
import { useDiscardGuard } from "../../../../shared/ui/dialogs/use-discard-guard";
import type { RecordParent } from "../../../report-sections";
import { useDraftStageMemory } from "../../../report-sections";
import { resolveDecisionFormSeed } from "../decision-edit-dialog-helpers";
import {
  deriveDecisionDialogModel,
  initialDecisionParent,
  isDecisionImpactOptional,
  resolveInitialDecisionStageNames,
  type UseDecisionEditDialogArgs,
} from "../decision-edit-dialog-model/decision-edit-dialog-model";
import { runDecisionSave } from "../decision-edit-dialog-model/decision-edit-dialog-save";
import { decisionFieldsView, useDecisionFormState } from "./use-decision-form-state";

interface UseDecisionEditDialogResult {
  isActivityParent: boolean;
  availableStages: readonly string[];
  isDeadEnd: boolean;
  impactOptional: boolean;
  headerProductName: string;
  handleSave: () => void;
  handleKeyDown: (e: React.KeyboardEvent) => void;
  requestClose: () => void;
  discardDialog: ReactNode;
  text: string;
  onTextChange: (value: string) => void;
  textError: string | undefined;
  deadline: string;
  onDeadlineChange: Dispatch<SetStateAction<string>>;
  impact: string;
  onImpactChange: (value: string) => void;
  impactError: string | undefined;
  parent: RecordParent;
  onParentChange: (next: RecordParent) => void;
  stageNames: string[];
  onStageChange: (next: string[]) => void;
  stageError: string | undefined;
  dialogSurfaceRef: RefObject<HTMLDivElement | null>;
  headerVerb: string;
  textRef: RefObject<HTMLTextAreaElement | null>;
  impactRef: RefObject<HTMLTextAreaElement | null>;
}

export function useDecisionEditDialog(
  args: UseDecisionEditDialogArgs,
): UseDecisionEditDialogResult {
  const { decision, onCancel } = args;
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();

  const dialogSurfaceRef = useRef<HTMLDivElement>(null);
  // Validation-focus targets: on a failed save, focus moves to the first
  // invalid control instead of sitting on the Save button.
  const textRef = useRef<HTMLTextAreaElement>(null);
  const impactRef = useRef<HTMLTextAreaElement>(null);

  const stageMemory = useDraftStageMemory();
  const seedParent = initialDecisionParent(args);
  const seed = {
    ...resolveDecisionFormSeed(decision, args.defaultOwner),
    stageNames: resolveInitialDecisionStageNames(args, seedParent, stageMemory),
  };
  const fields = useDecisionFormState(seed, () => initialDecisionParent(args));
  const snapshot = JSON.stringify([
    fields.text,
    fields.impact,
    fields.deadline,
    fields.parent,
    fields.stageNames,
  ]);
  const [baseline] = useState(snapshot);
  const { requestClose, discardDialog } = useDiscardGuard(
    snapshot !== baseline,
    onCancel,
    args.isPending,
  );
  // Escape + focus trap via the shared primitive; the surface autofocuses its
  // first field, and the primitive restores focus to the opener on close.
  useDialogFocus({
    open: true,
    onClose: requestClose,
    containerRef: dialogSurfaceRef,
  });
  const model = deriveDecisionDialogModel(args, fields.parent, fields.stageNames);

  function handleSave() {
    runDecisionSave({
      input: args,
      seed,
      fields,
      model,
      focusTargets: { textRef, impactRef, dialogSurfaceRef },
      locale,
    });
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      handleSave();
    }
  }

  return {
    dialogSurfaceRef,
    headerVerb: decision === null ? t("decision.headerAdd") : t("decision.headerEdit"),
    textRef,
    impactRef,
    ...decisionFieldsView(fields),
    isActivityParent: model.isActivityParent,
    availableStages: model.availableStages,
    isDeadEnd: model.isDeadEnd,
    impactOptional: isDecisionImpactOptional(args),
    headerProductName: model.headerProductName,
    handleSave,
    handleKeyDown,
    requestClose,
    discardDialog,
  };
}
