import type { CanonicalStatus, UnbackedMark } from "@weeklyreport/shared";
import { riskSeverityToCanonicalFloor, worstCanonicalStatus } from "@weeklyreport/shared";

import { isUnstagedProject } from "../stage-ownership/stage-ownership";
import type {
  StatusOverviewSection,
  StatusOverviewUnit,
} from "../status-overview-next-step/status-overview";

export interface ReportHealthUnit {
  readonly key: string;
  readonly name: string;
  readonly kind: "product" | "activity";
  readonly unstaged?: boolean;
  readonly status: CanonicalStatus;
  readonly unbackedMark: UnbackedMark | null;
  readonly stages: readonly {
    readonly name: string;
    readonly status: CanonicalStatus;
  }[];
  readonly missingStages: readonly string[];
  readonly risks: readonly {
    readonly id: string;
    readonly description: string;
    readonly impact: string;
    readonly mitigation: string;
    readonly locations: readonly string[];
    readonly severity: CanonicalStatus;
  }[];
  readonly historical: boolean;
}

export interface ReportHealthPulse {
  readonly units: readonly ReportHealthUnit[];
  readonly blocked: number;
  readonly atRisk: number;
  readonly missing: number;
  /** Products marked red or yellow without a risk; part of no other count. */
  readonly marked: number;
  readonly total: number;
}

type SectionRisk = StatusOverviewSection["risks"][number];

function riskId(risk: SectionRisk, index: number, unitKey: string): string {
  return risk.id ?? risk.stableId ?? `${unitKey}:risk:${index}`;
}

// The stages that place a risk in this unit, or null when it belongs elsewhere.
function unitLocations(
  risk: SectionRisk,
  unit: StatusOverviewUnit,
  stageNames: ReadonlySet<string> | null,
) {
  if (unit.kind !== "product") return risk.activityId === unit.id ? risk.stageNames : null;
  if (risk.projectId !== unit.id) return null;
  return projectLocations(risk.stageNames, stageNames);
}

function projectLocations(stages: readonly string[], stageNames: ReadonlySet<string> | null) {
  if (stageNames === null) return stages.length === 0 ? [] : null;
  const locations = stages.filter((stageName) => stageNames.has(stageName));
  return locations.length > 0 ? locations : null;
}

// Only an explicitly empty catalogue allows weekly risks. Other reporters may own all stages.
function riskStages(unit: StatusOverviewUnit, section: StatusOverviewSection) {
  const names = new Set(unit.stages.map((stage) => stage.name));
  if (unit.kind !== "product" || names.size > 0) return names;
  return isUnstagedProject(section.projects, unit.id) ? null : names;
}

function projectRisks(
  unit: StatusOverviewUnit,
  section: StatusOverviewSection,
): ReportHealthUnit["risks"] {
  if (unit.historical) return [];

  const stageNames = riskStages(unit, section);
  return section.risks.flatMap((risk, index) => {
    if (risk.risk.trim().length === 0) return [];

    const locations = unitLocations(risk, unit, stageNames);
    if (locations === null) return [];

    return [
      {
        id: riskId(risk, index, unit.key),
        description: risk.risk,
        impact: risk.impact,
        mitigation: risk.mitigation,
        locations,
        severity: riskSeverityToCanonicalFloor(risk.severity),
      },
    ];
  });
}

/** A submission default is not evidence of progress in the current week. */
function statusFromRisks(risks: ReportHealthUnit["risks"]): CanonicalStatus {
  const alarming = risks.filter((risk) => risk.impact.trim() && risk.mitigation.trim());
  return alarming.length > 0
    ? worstCanonicalStatus(alarming.map((risk) => risk.severity))
    : "empty";
}

function projectUnit(unit: StatusOverviewUnit, section: StatusOverviewSection): ReportHealthUnit {
  const risks = projectRisks(unit, section);
  return {
    key: unit.key,
    name: unit.name,
    kind: unit.kind,
    ...(unit.unstaged && { unstaged: true }),
    status: unit.historical || section.statusesFrozen ? unit.status : statusFromRisks(risks),
    unbackedMark: unit.unbackedMark ?? null,
    stages: unit.stages,
    missingStages: unit.stages
      .filter((stage) => stage.status === "empty")
      .map((stage) => stage.name),
    risks,
    historical: unit.historical,
  };
}

const PROBLEM_ORDER = ["blocked", "at-risk", "missing", "rest"] as const;

function isMissing(unit: ReportHealthUnit): boolean {
  return unit.status === "empty" || unit.missingStages.length > 0;
}

function problemCategory(unit: ReportHealthUnit): (typeof PROBLEM_ORDER)[number] {
  if (unit.status === "blocked") return "blocked";
  if (unit.status === "at-risk") return "at-risk";
  if (isMissing(unit)) return "missing";
  return "rest";
}

/** Projects the overview into a read-only, current-section health summary. */
export function projectReportHealthPulse(
  units: readonly StatusOverviewUnit[],
  section: StatusOverviewSection,
): ReportHealthPulse {
  const projected = units.map((unit) => projectUnit(unit, section));
  const current = projected.filter((unit) => !unit.historical);

  return {
    units: projected
      .map((unit, index) => ({ unit, index }))
      .sort(
        (left, right) =>
          PROBLEM_ORDER.indexOf(problemCategory(left.unit)) -
            PROBLEM_ORDER.indexOf(problemCategory(right.unit)) || left.index - right.index,
      )
      .map(({ unit }) => unit),
    blocked: current.filter((unit) => unit.status === "blocked").length,
    atRisk: current.filter((unit) => unit.status === "at-risk").length,
    missing: current.filter(isMissing).length,
    marked: current.filter((unit) => unit.unbackedMark !== null).length,
    total: current.length,
  };
}

/** Preview hides editing reminders without inventing a signal. */
export function previewHealth(unit: ReportHealthUnit): ReportHealthUnit {
  return { ...unit, missingStages: [] };
}
