import { deriveStageStatus } from "@weeklyreport/shared";

import { hasCompleteRiskDetails } from "../alarms/risk-completeness";
import { riskCoversStage } from "../stage-ownership/stage-tags";
import {
  stageStatusToTraffic,
  trafficToStageStatus,
} from "../status-overview-next-step/traffic-light";
import type { Product, RiskEntry } from "../status-overview-next-step/types";

// Non-empty complete risks whose selected stages cover this stage. A risk
// missing a detail stays a private draft and covers nothing.
export function coveringRisksForStage(
  risks: readonly RiskEntry[],
  productId: string,
  stageName: string,
): RiskEntry[] {
  return risks.filter(
    (r) =>
      r.productId === productId &&
      r.text.trim().length > 0 &&
      hasCompleteRiskDetails(r) &&
      riskCoversStage(r, stageName),
  );
}

// Unconditional derivation: covering risk floors UP; bare at-risk/blocked
// without a covering risk collapses DOWN to on-track (matches read model).
export function applyRiskSeverityFloor(
  products: readonly Product[],
  risks: readonly RiskEntry[],
): Product[] {
  return products.map((product) => ({
    ...product,
    stages: product.stages.map((stage) => {
      if (stage.ownership !== "mine") return stage;
      const covering = coveringRisksForStage(risks, product.id, stage.stageName);
      const floored = trafficToStageStatus(
        deriveStageStatus(stageStatusToTraffic(stage.status), covering),
      );
      return floored === stage.status ? stage : { ...stage, status: floored };
    }),
  }));
}

// Re-derive coveredByOwnRisk from live risks (products stay stable mid-session).
// Only own non-empty complete risks that explicitly name the stage set the flag.
export function annotateOwnRiskCoverage(
  products: readonly Product[],
  risks: readonly RiskEntry[],
): Product[] {
  return products.map((product) => ({
    ...product,
    stages: product.stages.map((stage) => {
      if (stage.ownership !== "mine") return stage;
      const covered = risks.some(
        (r) =>
          r.productId === product.id &&
          r.text.trim().length > 0 &&
          hasCompleteRiskDetails(r) &&
          Array.isArray(r.stageNames) &&
          r.stageNames.length > 0 &&
          riskCoversStage(r, stage.stageName),
      );
      return stage.coveredByOwnRisk === covered ? stage : { ...stage, coveredByOwnRisk: covered };
    }),
  }));
}
