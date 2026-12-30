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
  readonly reportedStatus?: TrafficLightStatus | null | undefined;
  readonly stageSet?: readonly { readonly stageName: string }[] | undefined;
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
 * stage raise an alarm. A green mark alone means "on track"; a red or yellow
 * one that no risk explains says nothing certain, so the stage has no status,
 * and neither has an unmarked one.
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
  return alarm ?? (asTrafficLight(mark) === "green" ? "green" : null);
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

interface ActivityStatus {
  /** The worst of the mark and the risks, as the reader of a section gets it. */
  readonly derivedStatus: TrafficLightStatus | null;
  readonly status: TrafficLightStatus | null;
}

/**
 * A publication keeps even an explicitly empty signal. Live activities may
 * fall back to a green mark, but only covering risks can raise an alarm.
 */
export function activityStatusIn(
  activity: ActivityStatus,
  statusesFrozen = false,
): TrafficLightStatus | null {
  if (statusesFrozen) return activity.derivedStatus;
  return activity.derivedStatus ?? deriveStageStatus(activity.status, []);
}

/** The activity's own red or yellow mark when no risk explains it. */
export function activityUnbackedMark(activity: ActivityStatus): UnbackedMark | null {
  return activity.derivedStatus === null ? worstUnbackedMark([activity.status]) : null;
}

const markWithoutRisk = (
  mark: string | null | undefined,
  covered: boolean,
): TrafficLightStatus | null => (covered ? null : asTrafficLight(mark));

/** The mark to disclose when several apply: red outweighs yellow, and green needs no explanation. */
export function worstUnbackedMark(
  marks: readonly (TrafficLightStatus | null)[],
): UnbackedMark | null {
  if (marks.includes("red")) return "red";
  return marks.includes("yellow") ? "yellow" : null;
}

// An unfinished detail is null in storage and empty text in the author's form.
const isFilled = (text: string | null): boolean => text !== null && text.trim() !== "";

function hasRiskDetails(risk: StatusRisk): boolean {
  return risk.risk?.trim() !== "" && isFilled(risk.impact) && isFilled(risk.mitigation);
}

/** A weekly confirmation can be green. Only a complete risk can raise an alarm. */
export function deriveUnstagedStatus(
  stored: TrafficLightStatus | null,
  ownRisks: readonly StatusRisk[],
): { derivedStatus: TrafficLightStatus | null; alarmFloor: TrafficLightStatus | null } {
  const alarmFloor = deriveStageStatus(null, ownRisks.filter(hasRiskDetails));
  return { derivedStatus: alarmFloor ?? (stored === "green" ? stored : null), alarmFloor };
}

/** The complete risks of a product: the only ones that raise an alarm on it. */
export function alarmingRisks<TRisk extends StatusRisk>(
  projectId: string,
  risks: readonly TRisk[],
): readonly TRisk[] {
  return risks.filter((risk) => risk.projectId === projectId && hasRiskDetails(risk));
}

// An empty ownership list can also mean other reporters hold all stages.
function statusWithoutOwnedStages(
  project: StatusProject,
  risks: readonly StatusRisk[],
): ProductStatus {
  if (project.stageSet?.length !== 0) return { status: project.trafficLight, unbackedMark: null };
  const ownRisks = risks.filter((risk) => risk.projectId === project.projectId);
  // Older payloads only carry trafficLight. An explicit null means no mark.
  const { reportedStatus = project.trafficLight } = project;
  const { derivedStatus } = deriveUnstagedStatus(reportedStatus, ownRisks);
  return {
    status: derivedStatus,
    unbackedMark: derivedStatus === null ? worstUnbackedMark([reportedStatus]) : null,
  };
}

/** An empty catalogue stage set means weekly reporting. */
export function deriveProductStatus(
  project: StatusProject,
  risks: readonly StatusRisk[],
): ProductStatus {
  const ownedStages = project.ownedStages ?? [];
  if (ownedStages.length === 0) return statusWithoutOwnedStages(project, risks);
  const alarming = alarmingRisks(project.projectId, risks);
  const stages = ownedStages.map((stage) => {
    const covering = alarming.filter((risk) => riskCoversStage(risk, stage.stageName));
    return {
      status: deriveStageStatus(stage.status, covering),
      mark: markWithoutRisk(stage.status, covering.length > 0),
    };
  });
  const status = aggregateTrafficLight(stages.map((stage) => stage.status));
  const unbackedMark = worstUnbackedMark(stages.map(({ mark }) => mark));
  // One unexplained stage leaves the whole product unknown unless a risk alarms.
  return { status: status === "green" && unbackedMark ? null : status, unbackedMark };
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
    unbackedMark: worstUnbackedMark([derived.unbackedMark, markWithoutRisk(status, isExplained)]),
  };
}
