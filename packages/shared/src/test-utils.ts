import type { TrafficLightStatus } from "./schemas/primitives/report-primitives.schema.js";
import type { ReportSectionReadModel } from "./schemas/report-sections/record-omission-disclosure/section.schema.js";

/**
 * Rejects a promise with the exact caller-supplied reason, preserving non-Error
 * rejections (undefined, strings, plain objects, abort reasons) without coercion.
 */
export function rejectWith(reason: unknown): Promise<never> {
  // Promise executors receive resolve first; only reject is needed to force the rejection.
  return new Promise<never>((_resolve, reject) => {
    Reflect.apply(reject, undefined, [reason]);
  });
}

/**
 * Calls a function with intentionally statically-invalid arguments, so runtime
 * input guards can be exercised without weakening the production types.
 */
export function callUnchecked<TResult>(
  fn: (...args: never[]) => TResult,
  thisArg: unknown,
  args: readonly unknown[],
): TResult {
  return Reflect.apply(fn, thisArg, args) as TResult;
}

interface StatusRuleCase {
  readonly name: string;
  /** What the author set on the stage. */
  readonly mark: TrafficLightStatus | null;
  readonly risk?: { readonly severity: "blocked" | "at-risk"; readonly mitigation: string | null };
  readonly status: TrafficLightStatus | null;
  readonly unbackedMark: "red" | "yellow" | null;
}

/** One data set for the product status rule: every report surface must give these answers. */
export const STATUS_RULE_CASES: readonly StatusRuleCase[] = [
  { name: "Red mark, no risk", mark: "red", status: "green", unbackedMark: "red" },
  { name: "Yellow mark, no risk", mark: "yellow", status: "green", unbackedMark: "yellow" },
  {
    name: "Red mark, at-risk risk",
    mark: "red",
    risk: { severity: "at-risk", mitigation: "Escalate" },
    status: "yellow",
    unbackedMark: null,
  },
  {
    name: "Green mark, blocked risk",
    mark: "green",
    risk: { severity: "blocked", mitigation: "Escalate" },
    status: "red",
    unbackedMark: null,
  },
  {
    name: "No mark, blocked risk",
    mark: null,
    risk: { severity: "blocked", mitigation: "Escalate" },
    status: "red",
    unbackedMark: null,
  },
  { name: "Green mark, no risk", mark: "green", status: "green", unbackedMark: null },
  { name: "No mark, no risk", mark: null, status: null, unbackedMark: null },
  {
    name: "No mark, unfinished blocked risk",
    mark: null,
    risk: { severity: "blocked", mitigation: null },
    status: null,
    unbackedMark: null,
  },
];

/** The one stage each product of the data set has. */
export const STATUS_RULE_STAGE = "Development";

const STATUS_RULE_ID_PREFIX = {
  product: "10000000",
  stage: "20000000",
  section: "30000000",
  report: "40000000",
  author: "50000000",
  risk: "60000000",
  riskLineage: "70000000",
} as const;

const statusRuleId = (kind: keyof typeof STATUS_RULE_ID_PREFIX, index = 0): string =>
  `${STATUS_RULE_ID_PREFIX[kind]}-0000-4000-8000-${String(index + 1).padStart("000000000000".length, "0")}`;

/** Product id of the data set's case at the given position. */
export function statusRuleProductId(index: number): string {
  return statusRuleId("product", index);
}

type StatusRuleStage = ReportSectionReadModel["projects"][number]["stageSet"][number];

function statusRuleProjects(stage: StatusRuleStage): ReportSectionReadModel["projects"] {
  return STATUS_RULE_CASES.map((entry, index) => ({
    projectId: statusRuleProductId(index),
    projectName: entry.name,
    trafficLight: "red",
    ownedStages: [{ ...stage, status: entry.mark }],
    stageSet: [stage],
    ownerGroupId: null,
  }));
}

function statusRuleRisks(): ReportSectionReadModel["risks"] {
  return STATUS_RULE_CASES.flatMap(({ name, risk }, index) =>
    risk
      ? [
          {
            id: statusRuleId("risk", index),
            stableId: statusRuleId("riskLineage", index),
            projectId: statusRuleProductId(index),
            activityId: null,
            risk: `Risk of ${name}`,
            impact: "Delivery slips",
            mitigation: risk.mitigation ?? "",
            severity: risk.severity,
            stageNames: [STATUS_RULE_STAGE],
          },
        ]
      : [],
  );
}

/**
 * The data set as one live section. Every stored product status is red, as an
 * earlier blocker would leave it, so a surface that reads it gives a wrong answer.
 * An unfinished risk has empty details, as the author's form holds it.
 */
export function statusRuleSection(): ReportSectionReadModel {
  const stage = { stageId: statusRuleId("stage"), stageName: STATUS_RULE_STAGE, sortOrder: 1 };
  return {
    reportSectionId: statusRuleId("section"),
    reportId: statusRuleId("report"),
    authorId: statusRuleId("author"),
    authorName: "Synthetic Lead",
    authorRole: "lead",
    version: 1,
    status: "submitted",
    submittedAt: new Date("2026-05-08T10:00:00.000Z"),
    late: false,
    projects: statusRuleProjects(stage),
    referencedProjects: [],
    items: [],
    risks: statusRuleRisks(),
    decisions: [],
    activities: [],
    reviews: [],
  };
}
