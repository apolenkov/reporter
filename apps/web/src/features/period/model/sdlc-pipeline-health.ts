import { worstCanonicalStatus } from "@weeklyreport/shared";
import type { CSSProperties } from "react";

import type { Product, StageAssignment, StageStatus } from "../../report-sections";
import { STATUS_CONFIG, trafficToStageStatus } from "../../report-sections";
import type { CrossAuthorEntry } from "./sdlc-cross-author";

// Left 4px stripe = health only; completeness lives on the right (ring + N/M).
// paddingLeft offsets the wider left border so content padding reads equal.
const STRIPE_BY_STATUS: Record<StageStatus, string> = {
  blocked: "var(--color-chip-blocked-border)",
  "at-risk": "var(--color-status-at-risk-border)",
  "on-track": "var(--color-chip-on-track-border)",
  empty: "var(--color-border)",
};

// Health severity order comes from the shared canonical ladder
// (blocked > at-risk > on-track > empty; empty = nothing set yet).
const worstStatusOf = worstCanonicalStatus;

function collapsedStatus(statuses: ReadonlySet<StageStatus>): StageStatus {
  if (statuses.has("blocked")) return "blocked";
  if (statuses.has("at-risk")) return "at-risk";
  if (statuses.has("empty")) return "empty";
  return "on-track";
}

// `+N more` colour: blocked > at-risk > empty > on-track across hidden stages.
export function collapsedIndicatorColors(statuses: readonly StageStatus[]): {
  border: string;
  text: string;
} {
  const set = new Set(statuses);
  const status: StageStatus = collapsedStatus(set);
  return {
    border: STATUS_CONFIG[status].border,
    text: STATUS_CONFIG[status].text,
  };
}

function worstOwnStatus(stages: readonly StageAssignment[]): StageStatus {
  return worstStatusOf(stages.filter((s) => s.ownership === "mine").map((s) => s.status));
}

// Health = max(own, foreign). Foreign is risk-derived via crossAuthors; empty/null no-ops.
function worstForeignSeverity(
  productId: string,
  crossAuthors: readonly CrossAuthorEntry[],
): StageStatus {
  const severities = crossAuthors
    .filter((ca) => ca.projectId === productId)
    .flatMap((ca) => ca.stages)
    .map<StageStatus>((s) => trafficToStageStatus(s.status));
  return worstStatusOf(severities);
}

export function productHealthStatus(
  product: Product,
  crossAuthors: readonly CrossAuthorEntry[],
): StageStatus {
  return worstStatusOf([
    worstOwnStatus(product.stages),
    worstForeignSeverity(product.id, crossAuthors),
  ]);
}

// Own-input completeness. Must be fed the RAW product, never the render-time
// severity floor — the floor colors untouched stages and would inflate it.
// Rules: openspec/specs/lead-pipeline-card/spec.md.
export interface CompletenessState {
  filled: number;
  total: number;
  complete: boolean;
}

export function computeCompleteness(product: Product): CompletenessState {
  const mine = product.stages.filter((s) => s.ownership === "mine");
  const filled = mine.filter((s) => s.status !== "empty" || s.coveredByOwnRisk === true).length;
  return {
    filled,
    total: mine.length,
    complete: mine.length > 0 && filled === mine.length,
  };
}

export function getProductCardStyle(status: StageStatus): CSSProperties {
  return {
    background: "var(--color-card)",
    border: "1px solid var(--color-border-subtle)",
    borderLeft: `4px solid ${STRIPE_BY_STATUS[status]}`,
    paddingLeft: "calc(1rem - 3px)",
  };
}
