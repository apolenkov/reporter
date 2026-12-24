import type { Dispatch, SetStateAction } from "react";
import { useMemo, useState } from "react";

import type {
  ParentActivityOption,
  Product,
  RecordParent,
  RiskEntry,
} from "../../../report-sections";
import {
  computeEffectiveStageNames,
  isZeroOwnedStageDeadEnd,
  resolveInitialStageNames,
  resolveRecordParent,
  useDraftStageMemory,
} from "../../../report-sections";
import {
  computePreCheckedStages,
  deriveFromPreChecked,
  resolveRiskParentName,
  type RiskSeverity,
} from "../review-acknowledge-bar/risk-edit-dialog-helpers";

interface UseRiskEditParentStageArgs {
  readonly risk: RiskEntry | null;
  readonly isCreate: boolean;
  readonly products: readonly Product[];
  readonly activities: readonly ParentActivityOption[];
  readonly defaultProductId?: string | undefined;
  readonly defaultActivityId?: string | undefined;
  readonly initialStageNames?: readonly string[] | undefined;
  readonly initialSeverity?: RiskSeverity | undefined;
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
}

function createSeedProduct(
  products: readonly Product[],
  defaultProductId: string | undefined,
): Product | undefined {
  if (defaultProductId) return products.find((p) => p.id === defaultProductId);
  return products[0];
}

function productAvailableStages(
  isActivityParent: boolean,
  parentId: string | undefined,
  stagesForProduct: RiskParentDerivationArgs["stagesForProduct"],
): readonly string[] {
  if (isActivityParent || !parentId) return [];
  return stagesForProduct?.(parentId) ?? [];
}

interface RiskEditSeeds {
  readonly severity: RiskSeverity;
  readonly setSeverity: Dispatch<SetStateAction<RiskSeverity>>;
  readonly parent: RecordParent;
  readonly setParent: Dispatch<SetStateAction<RecordParent>>;
  readonly stageNames: string[];
  readonly setStageNames: Dispatch<SetStateAction<string[]>>;
  readonly parentError: string | undefined;
  readonly setParentError: Dispatch<SetStateAction<string | undefined>>;
  readonly stageError: string | undefined;
  readonly setStageError: Dispatch<SetStateAction<string | undefined>>;
}

// Chip-raise initialSeverity wins over the severity derived from the
// product's pre-flagged stages.
function useSeveritySeed(args: UseRiskEditParentStageArgs, seedProduct: Product | undefined) {
  return useState<RiskSeverity>(() => {
    if (args.risk?.severity) return args.risk.severity;
    if (args.initialSeverity) return args.initialSeverity;
    const ownedStages = args.stagesForProduct?.(seedProduct?.id ?? "") ?? [];
    return deriveFromPreChecked(seedProduct, ownedStages);
  });
}

// An empty default id means no default, as a missing one does.
function seededProductId(explicit: string | undefined, fallback: string | undefined) {
  if (explicit) return explicit;
  return fallback;
}

// Product XOR activity; pill-raise activity beats default product seed.
function seedRecordParent(
  args: UseRiskEditParentStageArgs,
  seedProduct: Product | undefined,
): RecordParent {
  const { risk, isCreate, products, activities } = args;
  return resolveRecordParent(
    risk ?? {},
    {
      productId: isCreate
        ? seededProductId(args.defaultProductId, seedProduct?.id)
        : seedProduct?.id,
      activityId: isCreate ? args.defaultActivityId : undefined,
    },
    { activities, products },
  );
}

// Edit restores saved stages; create starts from an explicit chip-raise
// prefill, the open draft's remembered stage for this product, or the sole
// owned stage. preCheckedStages stays info only.
function useStageNamesSeed(args: UseRiskEditParentStageArgs, seedParent: RecordParent) {
  const { risk, isCreate, stagesForProduct } = args;
  const stageMemory = useDraftStageMemory();
  const seedProductId = seedParent.kind === "product" ? seedParent.id : undefined;
  return useState<string[]>(() => [
    ...resolveInitialStageNames({
      isCreate,
      storedStageNames: risk?.stageNames,
      explicitStageNames: args.initialStageNames,
      rememberedStageName:
        isCreate && seedProductId !== undefined ? stageMemory?.recall(seedProductId) : undefined,
      availableStages: seedProductId === undefined ? [] : (stagesForProduct?.(seedProductId) ?? []),
    }),
  ]);
}

// All four seeds are computed once on mount and stay sticky: re-deriving them
// from the current parent would overwrite what the user has already typed.
function useRiskEditSeeds(args: UseRiskEditParentStageArgs): RiskEditSeeds {
  const { risk, isCreate, products } = args;
  const seedProduct = isCreate
    ? createSeedProduct(products, args.defaultProductId)
    : products.find((p) => p.id === risk?.productId);
  const [severity, setSeverity] = useSeveritySeed(args, seedProduct);
  const seedParent = seedRecordParent(args, seedProduct);
  const [parent, setParent] = useState<RecordParent>(seedParent);
  const [stageNames, setStageNames] = useStageNamesSeed(args, seedParent);
  const [parentError, setParentError] = useState<string | undefined>(undefined);
  const [stageError, setStageError] = useState<string | undefined>(undefined);

  return {
    severity,
    setSeverity,
    parent,
    setParent,
    stageNames,
    setStageNames,
    parentError,
    setParentError,
    stageError,
    setStageError,
  };
}

interface RiskParentDerivationArgs {
  readonly parent: RecordParent;
  readonly isActivityParent: boolean;
  readonly products: readonly Product[];
  readonly activities: readonly ParentActivityOption[];
  readonly stageNames: readonly string[];
  readonly risk: RiskEntry | null;
  readonly stagesForProduct?: ((productId: string) => readonly string[]) | undefined;
}

interface RiskParentDerivations {
  readonly preCheckedStages: readonly PreCheckedStage[];
  readonly availableStages: readonly string[];
  readonly effectiveStageNames: readonly string[];
  readonly isDeadEnd: boolean;
  readonly selectedActivity: ParentActivityOption | undefined;
  readonly parentName: string;
}

function usePreCheckedStages(
  parentProduct: Product | undefined,
  parentId: string | undefined,
  stagesForProduct: RiskParentDerivationArgs["stagesForProduct"],
) {
  return useMemo(
    () =>
      computePreCheckedStages(parentProduct, parentId ? (stagesForProduct?.(parentId) ?? []) : []),
    [parentProduct, parentId, stagesForProduct],
  );
}

// Tracks the selected parent (not the mount-time seed) so the stage strip and
// the header name follow the user's current choice.
function useRiskParentDerivations(args: RiskParentDerivationArgs): RiskParentDerivations {
  const { parent, isActivityParent, products, activities } = args;
  const { stageNames, risk, stagesForProduct } = args;
  const parentId = parent.kind === "unresolved" ? undefined : parent.id;
  const parentProduct = parentId ? products.find((p) => p.id === parentId) : undefined;
  const preCheckedStages = usePreCheckedStages(parentProduct, parentId, stagesForProduct);

  // Activities own no SDLC stage — no stages and no dead-end.
  const availableStages = productAvailableStages(isActivityParent, parentId, stagesForProduct);
  const effectiveStageNames = computeEffectiveStageNames(stageNames, availableStages);
  const selectedActivity = parentId ? activities.find((a) => a.id === parentId) : undefined;

  return {
    preCheckedStages,
    availableStages,
    effectiveStageNames,
    isDeadEnd:
      !isActivityParent &&
      parentId !== undefined &&
      isZeroOwnedStageDeadEnd(availableStages, effectiveStageNames),
    selectedActivity,
    parentName: resolveRiskParentName({
      isActivityParent,
      selectedActivity,
      products,
      parentId: parentId ?? "",
      risk,
    }),
  };
}

interface PreCheckedStage {
  readonly name: string;
  readonly severity: RiskSeverity;
}

export interface RiskEditParentStage {
  readonly preCheckedStages: readonly PreCheckedStage[];
  readonly availableStages: readonly string[];
  readonly effectiveStageNames: readonly string[];
  readonly isDeadEnd: boolean;
  readonly selectedActivity: ParentActivityOption | undefined;
  readonly parentName: string;
  readonly severity: RiskSeverity;
  readonly setSeverity: Dispatch<SetStateAction<RiskSeverity>>;
  readonly parent: RecordParent;
  readonly stageNames: string[];
  readonly parentError: string | undefined;
  readonly setParentError: Dispatch<SetStateAction<string | undefined>>;
  readonly stageError: string | undefined;
  readonly setStageError: Dispatch<SetStateAction<string | undefined>>;
  readonly isActivityParent: boolean;
  readonly handleStageChange: (nextStageNames: string[]) => void;
  readonly setParentAndStages: (nextParent: RecordParent) => void;
}

function stageHandlers(state: RiskEditSeeds) {
  return {
    handleStageChange: (nextStageNames: string[]) => {
      state.setStageNames(nextStageNames);
      if (nextStageNames.length > 0) state.setStageError(undefined);
    },
    setParentAndStages: (nextParent: RecordParent) => {
      state.setParent(nextParent);
      state.setParentError(undefined);
      // Stage selection and its validation belong to the selected parent.
      state.setStageNames([]);
      state.setStageError(undefined);
    },
  };
}

export function useRiskEditParentStage(args: UseRiskEditParentStageArgs): RiskEditParentStage {
  const state = useRiskEditSeeds(args);
  const { parent, stageNames } = state;
  const isActivityParent = parent.kind === "activity";
  const derived = useRiskParentDerivations({ ...args, parent, isActivityParent, stageNames });

  return {
    severity: state.severity,
    setSeverity: state.setSeverity,
    parent,
    stageNames,
    parentError: state.parentError,
    setParentError: state.setParentError,
    stageError: state.stageError,
    setStageError: state.setStageError,
    isActivityParent,
    ...stageHandlers(state),
    ...derived,
  };
}
