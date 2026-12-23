import {
  type RiskSeverity,
  type TrafficLightStatus,
  trafficLightStatusSchema,
} from "../schemas/primitives/report-primitives.schema.js";
import { riskCoversStage } from "../schemas/stages/stage-names.js";
import {
  canonicalToTrafficLight,
  riskSeverityToCanonicalFloor,
} from "../schemas/status/canonical-status.js";
import { aggregateTrafficLight } from "./traffic-light-aggregation.js";

/** Returns an admitted traffic light or null without coercing unknown values. */
export function asTrafficLight(status: string | null | undefined): TrafficLightStatus | null {
  // The canonical schema owns the admitted vocabulary; anything else,
  // null/undefined included, reads as "not rated".
  const parsed = trafficLightStatusSchema.safeParse(status);
  return parsed.success ? parsed.data : null;
}

/** A red or yellow mark that no complete risk explains. */
export type UnbackedMark = Exclude<TrafficLightStatus, "green">;

interface StatusProject {
  readonly projectId: string;
  readonly trafficLight: TrafficLightStatus | null;
  readonly ownedStages?:
    | readonly { readonly stageName: string; readonly status?: string | null | undefined }[]
    | undefined;
}

interface StatusRisk {
  readonly projectId?: string | null | undefined;
  readonly risk?: string | undefined;
  readonly severity: RiskSeverity;
  readonly impact: string | null;
  readonly mitigation: string | null;
  readonly stageNames?: readonly string[] | undefined;
}

interface ProductStatus {
  readonly status: TrafficLightStatus | null;
  readonly unbackedMark: UnbackedMark | null;
}

/**
 * The single status rule for one stage. Only the complete risks that cover the
 * stage raise an alarm; the author's mark alone says no more than "on track",
 * whatever its color, and an unmarked stage has no status.
 */
export function deriveStageStatus(
  mark: string | null | undefined,
  coveringRisks: readonly { readonly severity: RiskSeverity }[],
): TrafficLightStatus | null {
  const alarm = aggregateTrafficLight(
    coveringRisks.map(({ severity }) =>
      canonicalToTrafficLight(riskSeverityToCanonicalFloor(severity)),
    ),
  );
  return alarm ?? (asTrafficLight(mark) === null ? null : "green");
}

/**
 * The status of a stage as every surface shows it. A published stage keeps the
 * status frozen with it; a live stage, and a stage of a snapshot older than the
 * frozen status, answers by the rule.
 */
export function stageStatusIn(
  stage: {
    readonly status?: string | null | undefined;
    readonly frozenStatus?: TrafficLightStatus | null | undefined;
  },
  coveringRisks: readonly { readonly severity: RiskSeverity }[],
): TrafficLightStatus | null {
  return stage.frozenStatus === undefined
    ? deriveStageStatus(stage.status, coveringRisks)
    : stage.frozenStatus;
}

function unbackedMarkOf(mark: string | null | undefined, covered: boolean): UnbackedMark | null {
  const light = asTrafficLight(mark);
  return covered || light === "green" ? null : light;
}

/** The mark to disclose when several apply: red outweighs yellow. */
export function worstUnbackedMark(marks: readonly (UnbackedMark | null)[]): UnbackedMark | null {
  if (marks.includes("red")) return "red";
  return marks.includes("yellow") ? "yellow" : null;
}

// An unfinished detail is null in storage and empty text in the author's form.
const isFilled = (text: string | null): boolean => text !== null && text.trim() !== "";

/** The complete risks of a product: the only ones that raise an alarm on it. */
export function alarmingRisks<TRisk extends StatusRisk>(
  projectId: string,
  risks: readonly TRisk[],
): readonly TRisk[] {
  return risks.filter(
    (risk) =>
      risk.projectId === projectId &&
      risk.risk?.trim() !== "" &&
      isFilled(risk.impact) &&
      isFilled(risk.mitigation),
  );
}

/**
 * The worst status of the author's own stages. A product without own stages
 * has nothing to derive from and keeps the status it came with.
 */
export function deriveProductStatus(
  project: StatusProject,
  risks: readonly StatusRisk[],
): ProductStatus {
  const ownedStages = project.ownedStages ?? [];
  if (ownedStages.length === 0) return { status: project.trafficLight, unbackedMark: null };
  const alarming = alarmingRisks(project.projectId, risks);
  const stages = ownedStages.map((stage) => {
    const covering = alarming.filter((risk) => riskCoversStage(risk, stage.stageName));
    return {
      status: deriveStageStatus(stage.status, covering),
      unbackedMark: unbackedMarkOf(stage.status, covering.length > 0),
    };
  });
  return {
    status: aggregateTrafficLight(stages.map(({ status }) => status)),
    unbackedMark: worstUnbackedMark(stages.map(({ unbackedMark }) => unbackedMark)),
  };
}

/**
 * The status of a section's product as every surface shows it. A section frozen
 * by a publication keeps the status it was published with; if today's rule does
 * not explain that status, it is disclosed as an unbacked mark.
 */
export function productStatusIn(
  section: {
    readonly statusesFrozen?: boolean | undefined;
    readonly risks: readonly StatusRisk[];
  },
  project: StatusProject,
): ProductStatus {
  const derived = deriveProductStatus(project, section.risks);
  if (section.statusesFrozen !== true) return derived;
  const status = project.trafficLight;
  const isExplained = aggregateTrafficLight([status, derived.status]) === derived.status;
  return {
    status,
    unbackedMark: worstUnbackedMark([derived.unbackedMark, unbackedMarkOf(status, isExplained)]),
  };
}
