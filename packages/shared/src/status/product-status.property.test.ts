import * as fc from "fast-check";
import { describe, expect, it } from "vitest";

import { deriveProductStatus, productStatusIn } from "./product-status.js";

type StageMark = string | null | undefined;
interface Stage {
  readonly stageName: string;
  readonly status?: StageMark;
}
type RiskSeverity = "blocked" | "at-risk";
interface Risk {
  readonly projectId?: string | null | undefined;
  readonly risk?: string | undefined;
  readonly severity: RiskSeverity;
  readonly impact: string | null;
  readonly mitigation: string | null;
  readonly stageNames?: readonly string[] | undefined;
}

const PRODUCT_ID = "product-1";
const OTHER_PRODUCT_ID = "product-2";
const STAGE_NAMES = ["Planning", "Design", "Development", "Pilot"] as const;

const stageNameArb = fc.constantFrom(...STAGE_NAMES);
const stageArb: fc.Arbitrary<Stage> = fc.record({
  stageName: stageNameArb,
  status: fc.constantFrom<StageMark>("red", "yellow", "green", "purple", null, undefined),
});
const riskArb: fc.Arbitrary<Risk> = fc.record({
  projectId: fc.constantFrom(PRODUCT_ID, OTHER_PRODUCT_ID, null, undefined),
  risk: fc.constantFrom("Risk text", "", " ".repeat(3), undefined),
  severity: fc.constantFrom<RiskSeverity>("blocked", "at-risk"),
  impact: fc.constantFrom("Impact text", "", " ".repeat(3), null),
  mitigation: fc.constantFrom("Mitigation text", "", " ".repeat(3), null),
  stageNames: fc.option(fc.array(stageNameArb, { maxLength: 3 }), { nil: undefined }),
});
const riskListArb = fc.array(riskArb, { maxLength: 6 });
const stagesArb = fc.array(stageArb, { minLength: 1, maxLength: 5 });

const isFilled = (text: string | null): boolean => text !== null && text.trim() !== "";

function isCompleteRisk(risk: Risk): boolean {
  return (
    risk.projectId === PRODUCT_ID &&
    risk.risk?.trim() !== "" &&
    isFilled(risk.impact) &&
    isFilled(risk.mitigation)
  );
}

function projectWith(
  ownedStages: readonly Stage[],
  trafficLight: "red" | "yellow" | "green" | null = null,
) {
  return { projectId: PRODUCT_ID, trafficLight, ownedStages };
}

function rank(status: string | null): number {
  if (status === "red") return 3;
  if (status === "yellow") return 2;
  return status === "green" ? 1 : 0;
}

function worstStatus(statuses: readonly (string | null)[]): string | null {
  return statuses.reduce<string | null>(
    (current, candidate) => (rank(candidate) > rank(current) ? candidate : current),
    null,
  );
}

function worstMark(marks: readonly (string | null)[]): string | null {
  if (marks.includes("red")) return "red";
  return marks.includes("yellow") ? "yellow" : null;
}

function alarmFor(covering: readonly Risk[]): "red" | "yellow" | null {
  if (covering.length === 0) return null;
  return covering.some(({ severity }) => severity === "blocked") ? "red" : "yellow";
}

function recognisedMark(mark: StageMark): "red" | "yellow" | "green" | null {
  return mark === "red" || mark === "yellow" || mark === "green" ? mark : null;
}

function expectedStage(stage: Stage, risks: readonly Risk[]) {
  const covering = risks.filter(
    (risk) => isCompleteRisk(risk) && (risk.stageNames?.includes(stage.stageName) ?? false),
  );
  const alarm = alarmFor(covering);
  const validMark = recognisedMark(stage.status);
  const unbacked = validMark === "red" || validMark === "yellow" ? validMark : null;
  return {
    status: alarm ?? (validMark === "green" ? "green" : null),
    unbackedMark: covering.length === 0 ? unbacked : null,
  };
}

describe("the product status rule — generated cases", () => {
  it("takes the worst status and unbacked mark of its own stages", async () => {
    await fc.assert(
      fc.property(stagesArb, riskListArb, (ownedStages, risks) => {
        const project = projectWith(ownedStages);
        const result = deriveProductStatus(project, risks);
        const stages = ownedStages.map((stage) => expectedStage(stage, risks));
        const worst = worstStatus(stages.map(({ status }) => status));
        const unbacked = worstMark(stages.map(({ unbackedMark }) => unbackedMark));
        // An unexplained mark leaves a calm product unknown and never hides an alarm.
        expect(result.status).toBe(worst === "green" && unbacked !== null ? null : worst);
        expect(result.unbackedMark).toBe(unbacked);
      }),
    );
  });

  it("raises an alarm only for a complete risk that covers an owned stage", async () => {
    await fc.assert(
      fc.property(stagesArb, riskListArb, (ownedStages, risks) => {
        const project = projectWith(ownedStages);
        const result = deriveProductStatus(project, risks);
        const completeRisks = risks.filter(isCompleteRisk);
        const covered = ownedStages.some((stage) =>
          completeRisks.some((risk) => risk.stageNames?.includes(stage.stageName) ?? false),
        );
        expect(result.status === "red" || result.status === "yellow").toBe(covered);
        expect(deriveProductStatus(project, completeRisks)).toEqual(result);
      }),
    );
  });

  it("does not depend on the order of stages or risks", async () => {
    const shuffled = fc.tuple(stagesArb, riskListArb).chain(([ownedStages, risks]) =>
      fc
        .tuple(
          fc.shuffledSubarray(ownedStages, {
            minLength: ownedStages.length,
            maxLength: ownedStages.length,
          }),
          fc.shuffledSubarray(risks, { minLength: risks.length, maxLength: risks.length }),
        )
        .map(([shuffledStages, shuffledRisks]) => ({
          ownedStages,
          risks,
          shuffledStages,
          shuffledRisks,
        })),
    );
    await fc.assert(
      fc.property(shuffled, ({ ownedStages, risks, shuffledStages, shuffledRisks }) => {
        expect(deriveProductStatus(projectWith(shuffledStages), shuffledRisks)).toEqual(
          deriveProductStatus(projectWith(ownedStages), risks),
        );
      }),
    );
  });

  it("returns the same answer on recalculation and after storing the result", async () => {
    await fc.assert(
      fc.property(stagesArb, riskListArb, (ownedStages, risks) => {
        const project = projectWith(ownedStages, "red");
        const first = deriveProductStatus(project, risks);
        expect(deriveProductStatus(project, risks)).toEqual(first);
        expect(deriveProductStatus({ ...project, trafficLight: first.status }, risks)).toEqual(
          first,
        );
        expect(productStatusIn({ risks }, project)).toEqual(first);
        expect(productStatusIn({ risks }, { ...project, trafficLight: first.status })).toEqual(
          first,
        );
      }),
    );
  });

  it("keeps the given status of a product without own stages", async () => {
    await fc.assert(
      fc.property(
        fc.constantFrom("red", "yellow", "green", null),
        riskListArb,
        (trafficLight, risks) => {
          const project = projectWith([], trafficLight);
          expect(deriveProductStatus(project, risks)).toEqual({
            status: trafficLight,
            unbackedMark: null,
          });
        },
      ),
    );
  });
});
