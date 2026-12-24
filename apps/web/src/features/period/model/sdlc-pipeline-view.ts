import type { CSSProperties } from "react";

import type { Product, StageAssignment, StageStatus } from "../../report-sections";
import type { CrossAuthorEntry } from "./sdlc-cross-author";
import {
  foreignOwnersForProduct,
  hiddenStagesEffectiveStatuses,
  hiddenStagesRevealLines,
} from "./sdlc-hidden-stages";
import {
  collapsedIndicatorColors,
  type CompletenessState,
  computeCompleteness,
  getProductCardStyle,
  productHealthStatus,
} from "./sdlc-pipeline-health";

export interface ProductPipelineView {
  readonly rawProduct: Product;
  readonly cardStyle: CSSProperties;
  readonly completeness: CompletenessState;
  readonly showCompletenessRing: boolean;
  readonly visibleStages: readonly StageAssignment[];
  readonly showNoOwnStagesNote: boolean;
  readonly hiddenStages: readonly StageAssignment[];
  readonly hiddenReveal: readonly string[];
  readonly hiddenStatuses: readonly StageStatus[];
  readonly hiddenColors: { border: string; text: string };
}

function splitStagesByVisibility(product: Product, visibilityMode: "mine" | "everyone") {
  if (visibilityMode !== "mine") return { visibleStages: product.stages, hiddenStages: [] };
  return {
    visibleStages: product.stages.filter((s) => s.ownership === "mine"),
    hiddenStages: product.stages.filter((s) => s.ownership !== "mine"),
  };
}

function summarizeHiddenStages(
  hiddenStages: readonly StageAssignment[],
  productId: string,
  crossAuthors: readonly CrossAuthorEntry[],
) {
  const foreignOwners = foreignOwnersForProduct(productId, crossAuthors);
  const hiddenStatuses = hiddenStagesEffectiveStatuses(hiddenStages, foreignOwners);
  return {
    hiddenReveal: hiddenStagesRevealLines(hiddenStages, foreignOwners),
    hiddenStatuses,
    hiddenColors: collapsedIndicatorColors(hiddenStatuses),
  };
}

// Completeness reads the RAW pre-floor product; health reads the risk-floored
// product plus crossAuthors. visibilityMode only narrows which chips render.
export function deriveProductPipelineView(args: {
  readonly product: Product;
  readonly rawProducts: readonly Product[] | undefined;
  readonly crossAuthors: readonly CrossAuthorEntry[];
  readonly visibilityMode: "mine" | "everyone";
  readonly readOnly: boolean;
}): ProductPipelineView {
  const { product, rawProducts, crossAuthors, visibilityMode, readOnly } = args;

  const rawProduct = rawProducts?.find((p) => p.id === product.id) ?? product;
  const completeness = computeCompleteness(rawProduct);
  const showCompletenessRing = !readOnly && completeness.total > 0 && !completeness.complete;

  const { visibleStages, hiddenStages } = splitStagesByVisibility(product, visibilityMode);
  const showNoOwnStagesNote = visibilityMode === "mine" && visibleStages.length === 0;

  return {
    rawProduct,
    cardStyle: getProductCardStyle(productHealthStatus(product, crossAuthors)),
    completeness,
    showCompletenessRing,
    visibleStages,
    showNoOwnStagesNote,
    hiddenStages,
    ...summarizeHiddenStages(hiddenStages, product.id, crossAuthors),
  };
}
