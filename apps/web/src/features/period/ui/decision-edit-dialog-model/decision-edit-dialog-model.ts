import type { Dispatch, SetStateAction } from "react";

import type {
  DecisionEntry,
  DraftStageMemory,
  ParentActivityOption,
  Product,
  RecordParent,
} from "../../../report-sections";
import {
  computeEffectiveStageNames,
  isZeroOwnedStageDeadEnd,
  resolveInitialStageNames,
  resolveRecordParent,
} from "../../../report-sections";
import {
  type DecisionFieldErrors,
  resolveDecisionProductName,
} from "../decision-edit-dialog-helpers";

export interface UseDecisionEditDialogArgs {
  readonly decision: DecisionEntry | null;
  readonly defaultOwner?: string | undefined;
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
  readonly products?: readonly Product[] | undefined;
  readonly activities: readonly ParentActivityOption[];
  readonly defaultProductId?: string | undefined;
  readonly defaultActivityId?: string | undefined;
  readonly onSave: (next: DecisionEntry) => void;
  readonly onCancel: () => void;
  readonly isPending?: boolean | undefined;
  /** The author's own form: a decision may be saved before its impact. */
  readonly unfinishedAllowed?: boolean | undefined;
  readonly publishedLocked?: boolean | undefined;
}

// Impact may stay blank only on the author's form, and only for a decision that
// is new or still unfinished: a finished decision never loses its impact.
export function isDecisionImpactOptional(
  args: Pick<UseDecisionEditDialogArgs, "decision" | "unfinishedAllowed" | "publishedLocked">,
): boolean {
  return (
    args.publishedLocked !== true &&
    args.unfinishedAllowed === true &&
    (args.decision === null || args.decision.impact.trim().length === 0)
  );
}

export interface DecisionDialogModel {
  readonly isActivityParent: boolean;
  readonly availableStages: readonly string[];
  readonly effectiveStageNames: readonly string[];
  readonly isDeadEnd: boolean;
  readonly selectedActivity: ParentActivityOption | undefined;
  readonly selectedProduct: Product | undefined;
  readonly headerProductName: string;
}

export interface DecisionFormState {
  readonly text: string;
  readonly setText: Dispatch<SetStateAction<string>>;
  readonly impact: string;
  readonly setImpact: Dispatch<SetStateAction<string>>;
  readonly deadline: string;
  readonly setDeadline: Dispatch<SetStateAction<string>>;
  readonly parent: RecordParent;
  readonly setParent: Dispatch<SetStateAction<RecordParent>>;
  readonly stageNames: string[];
  readonly setStageNames: Dispatch<SetStateAction<string[]>>;
  readonly errors: DecisionFieldErrors;
  readonly setErrors: Dispatch<SetStateAction<DecisionFieldErrors>>;
}

// Parent is product or activity; seeded from the row (edit) or default product
// / first activity (create). Shared seed rule with item/risk dialogs.
export function initialDecisionParent(args: UseDecisionEditDialogArgs): RecordParent {
  const { defaultProductId } = args;
  // "" means no default product, so `??` would not keep the meaning.
  const productId =
    defaultProductId === undefined || defaultProductId === ""
      ? args.products?.[0]?.id
      : defaultProductId;
  return resolveRecordParent(
    args.decision ?? {},
    args.defaultActivityId ? { activityId: args.defaultActivityId } : { productId },
    { activities: args.activities, products: args.products ?? [] },
  );
}

// Create starts from the open draft's remembered stage for the seeded product;
// edit restores the stored stages and never substitutes a default.
export function resolveInitialDecisionStageNames(
  args: UseDecisionEditDialogArgs,
  parent: RecordParent,
  stageMemory: DraftStageMemory | null,
): string[] {
  const productId = parent.kind === "product" ? parent.id : undefined;
  return [
    ...resolveInitialStageNames({
      isCreate: args.decision === null,
      storedStageNames: args.decision?.stageNames,
      rememberedStageName:
        args.decision === null && productId !== undefined
          ? stageMemory?.recall(productId)
          : undefined,
      availableStages: productId === undefined ? [] : (args.stagesForProduct?.(productId) ?? []),
    }),
  ];
}

function availableStagesForParent(
  isActivityParent: boolean,
  parentId: string | undefined,
  stagesForProduct: ((productId: string) => readonly string[]) | undefined,
): readonly string[] {
  if (isActivityParent) return [];
  if (!parentId) return [];
  return stagesForProduct?.(parentId) ?? [];
}

export function deriveDecisionDialogModel(
  args: UseDecisionEditDialogArgs,
  parent: RecordParent,
  stageNames: readonly string[],
): DecisionDialogModel {
  const isActivityParent = parent.kind === "activity";
  const parentId = parent.kind === "unresolved" ? undefined : parent.id;
  // Product parents need a concrete stage when the lead owns any; one owned
  // stage auto-selects; zero is a dead end. Activity parents hide stage UI.
  const availableStages = availableStagesForParent(
    isActivityParent,
    parentId,
    args.stagesForProduct,
  );
  const effectiveStageNames = computeEffectiveStageNames(stageNames, availableStages);
  const selectedProduct = parentId ? args.products?.find((p) => p.id === parentId) : undefined;
  return {
    isActivityParent,
    availableStages,
    effectiveStageNames,
    isDeadEnd: !isActivityParent && isZeroOwnedStageDeadEnd(availableStages, effectiveStageNames),
    selectedActivity: parentId ? args.activities.find((a) => a.id === parentId) : undefined,
    selectedProduct,
    headerProductName: resolveDecisionProductName(selectedProduct, args.decision),
  };
}
