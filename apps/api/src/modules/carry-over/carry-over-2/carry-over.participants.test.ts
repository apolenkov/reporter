import {
  type CarryOverExecution,
  type CarryOverRecord,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger/logger";
import {
  leadAlphaId,
  projectAlphaId,
  sourceReportId,
  targetReportId,
} from "../carry-over.contract.fixtures";
import {
  alphaSectionId,
  betaSectionId,
  editableState,
  type Item,
  leadBetaId,
  makeAuthorSection,
  makeDecision,
  makeItem,
  projectBetaId,
} from "./carry-over.participants.fixtures";
import {
  CarryOverDomainError,
  type CarryOverRepository,
  type CarryOverResult,
  CarryOverService,
} from "./carry-over.service";

function createStatefulRepo(input: {
  readonly source: ReportSectionReadModel[];
  readonly target: ReportSectionReadModel[];
}) {
  let sourceSections = structuredClone(input.source);
  let targetSections = structuredClone(input.target);
  const executions = new Map<
    string,
    { execution: CarryOverExecution; records: CarryOverRecord[] }
  >();
  const savedTargetSnapshots: ReportSectionReadModel[][] = [];

  const saveCarryOver = vi.fn(
    (
      execution: CarryOverExecution,
      records: CarryOverRecord[],
      planned: ReportSectionReadModel[],
    ): Promise<CarryOverResult> => {
      savedTargetSnapshots.push(structuredClone(planned));
      const prior = executions.get(execution.dedupeKey);
      const [primary] = planned;
      if (primary === undefined) {
        throw new Error("saveCarryOver must never receive an empty target section list");
      }
      if (prior) {
        return Promise.resolve({
          ...structuredClone(prior),
          targetSection: structuredClone(primary),
        });
      }
      targetSections = targetSections.map((current) => {
        const next = planned.find((item) => item.reportSectionId === current.reportSectionId);
        if (!next) return current;
        const added =
          next.items.length > current.items.length ||
          next.decisions.length > current.decisions.length;
        return {
          ...structuredClone(next),
          version: added ? current.version + 1 : current.version,
        };
      });
      executions.set(execution.dedupeKey, {
        execution: structuredClone(execution),
        records: structuredClone(records),
      });
      const written = targetSections.find(
        (section) => section.reportSectionId === primary.reportSectionId,
      );
      if (written === undefined) throw new Error("fake repository lost primary section");
      return Promise.resolve({
        execution: structuredClone(execution),
        records: structuredClone(records),
        targetSection: structuredClone(written),
      });
    },
  );

  const repository: CarryOverRepository = {
    findExecutionByDedupeKey: (key) =>
      Promise.resolve(structuredClone(executions.get(key)?.execution ?? null)),
    getSourceSections: () => Promise.resolve(structuredClone(sourceSections)),
    getTargetSections: () => Promise.resolve(structuredClone(targetSections)),
    findPreviousReportId: () => Promise.resolve(sourceReportId),
    getTargetReportState: () => Promise.resolve({ ...editableState }),
    saveCarryOver,
  };

  return {
    repository,
    saveCarryOver,
    savedTargetSnapshots,
    executionCount: () => executions.size,
    getTarget: (authorId: string) =>
      targetSections.find((section) => section.authorId === authorId),
    mutateSource: (updater: (current: ReportSectionReadModel[]) => ReportSectionReadModel[]) => {
      sourceSections = updater(sourceSections);
    },
    mutateTarget: (updater: (current: ReportSectionReadModel[]) => ReportSectionReadModel[]) => {
      targetSections = updater(targetSections);
    },
  };
}

function createService(repository: CarryOverRepository): CarryOverService {
  return new CarryOverService(repository, createNullLogger());
}

describe("CarryOverService — D2 failing example (define-carry-participants)", () => {
  it("carries Beta's unfinished items and unresolved decisions when Alpha has an empty carry-over and a submitted target section", async () => {
    const betaItemLineage = crypto.randomUUID();
    const betaDecisionLineage = crypto.randomUUID();
    const fake = createStatefulRepo({
      source: [
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadAlphaId,
          status: "submitted",
          items: [makeItem({ type: "current", workflowStatus: "done" })],
          decisions: [makeDecision({ resolvedAt: new Date("2026-12-12T10:00:00.000Z") })],
        }),
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadBetaId,
          status: "submitted",
          items: [
            makeItem({
              stableId: betaItemLineage,
              projectId: projectBetaId,
              type: "current",
              workflowStatus: "in_progress",
              text: "Beta unfinished work",
            }),
          ],
          decisions: [
            makeDecision({
              stableId: betaDecisionLineage,
              productId: projectBetaId,
              text: "Beta unresolved decision",
              resolvedAt: null,
            }),
          ],
        }),
      ],
      target: [
        makeAuthorSection({
          reportSectionId: alphaSectionId,
          reportId: targetReportId,
          authorId: leadAlphaId,
          status: "submitted",
          version: 3,
        }),
        makeAuthorSection({
          reportSectionId: betaSectionId,
          reportId: targetReportId,
          authorId: leadBetaId,
          status: "draft",
          version: 1,
        }),
      ],
    });

    const result = await createService(fake.repository).executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    expect(fake.executionCount()).toBe(1);
    expect(result.records).toHaveLength(2);
    expect(fake.savedTargetSnapshots[0]?.map((section) => section.authorId)).toEqual([leadBetaId]);
    expect(fake.getTarget(leadBetaId)?.items.map((item) => item.stableId)).toEqual([
      betaItemLineage,
    ]);
    expect(fake.getTarget(leadBetaId)?.decisions.map((decision) => decision.stableId)).toEqual([
      betaDecisionLineage,
    ]);
    expect(fake.getTarget(leadAlphaId)).toMatchObject({
      status: "submitted",
      version: 3,
      items: [],
      decisions: [],
    });
  });
});

// =============================================================================
// Green negative checks — strict safety boundaries that MUST remain preserved
// =============================================================================
describe("CarryOverService — submitted target rejection on real work", () => {
  it.each<{ readonly label: string; readonly item: () => Item }>([
    {
      label: "explicit next item",
      item: () => makeItem({ type: "next", workflowStatus: "planned", carriedOver: false }),
    },
    {
      label: "current item with nonblank nextStepText",
      item: () =>
        makeItem({
          type: "current",
          workflowStatus: "planned",
          nextStepText: "Complete rollout",
        }),
    },
    {
      label: "current in_progress continuation",
      item: () => makeItem({ type: "current", workflowStatus: "in_progress", carriedOver: false }),
    },
    {
      label: "unconfirmed carried current in_progress item",
      item: () => makeItem({ type: "current", workflowStatus: "in_progress", carriedOver: true }),
    },
  ])("rejects without partial writes when submitted Alpha has $label", async ({ item }) => {
    const fake = createStatefulRepo({
      source: [
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadAlphaId,
          status: "submitted",
          items: [item()],
        }),
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadBetaId,
          status: "submitted",
          items: [
            makeItem({
              projectId: projectBetaId,
              type: "current",
              workflowStatus: "in_progress",
            }),
          ],
        }),
      ],
      target: [
        makeAuthorSection({
          reportSectionId: alphaSectionId,
          reportId: targetReportId,
          authorId: leadAlphaId,
          status: "submitted",
        }),
        makeAuthorSection({
          reportSectionId: betaSectionId,
          reportId: targetReportId,
          authorId: leadBetaId,
          status: "draft",
        }),
      ],
    });

    await expect(
      createService(fake.repository).executeCarryOver(sourceReportId, targetReportId),
    ).rejects.toBeInstanceOf(CarryOverDomainError);
    expect(fake.saveCarryOver).not.toHaveBeenCalled();
    expect(fake.executionCount()).toBe(0);
    expect(fake.getTarget(leadBetaId)?.items).toEqual([]);
  });

  it("rejects without partial writes when submitted Alpha has 0 items but an unresolved decision with an attached parent", async () => {
    const fake = createStatefulRepo({
      source: [
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadAlphaId,
          status: "submitted",
          items: [],
          decisions: [makeDecision({ productId: projectAlphaId, resolvedAt: null })],
        }),
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadBetaId,
          status: "submitted",
          items: [
            makeItem({
              projectId: projectBetaId,
              type: "current",
              workflowStatus: "in_progress",
            }),
          ],
        }),
      ],
      target: [
        makeAuthorSection({
          reportSectionId: alphaSectionId,
          reportId: targetReportId,
          authorId: leadAlphaId,
          status: "submitted",
        }),
        makeAuthorSection({
          reportSectionId: betaSectionId,
          reportId: targetReportId,
          authorId: leadBetaId,
          status: "draft",
        }),
      ],
    });

    await expect(
      createService(fake.repository).executeCarryOver(sourceReportId, targetReportId),
    ).rejects.toBeInstanceOf(CarryOverDomainError);
    expect(fake.saveCarryOver).not.toHaveBeenCalled();
    expect(fake.executionCount()).toBe(0);
    expect(fake.getTarget(leadBetaId)?.items).toEqual([]);
  });
});

describe("CarryOverService — replay and lineage-deduplication safety boundaries", () => {
  it("rejects replay when Alpha confirmed and submitted previously carried work (blocks post-dedupe bypass)", async () => {
    const alphaLineage = crypto.randomUUID();
    const betaLineage = crypto.randomUUID();
    const fake = createStatefulRepo({
      source: [
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadAlphaId,
          status: "submitted",
          items: [
            makeItem({
              stableId: alphaLineage,
              type: "current",
              workflowStatus: "in_progress",
            }),
          ],
        }),
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadBetaId,
          status: "submitted",
          items: [
            makeItem({
              stableId: betaLineage,
              projectId: projectBetaId,
              type: "current",
              workflowStatus: "in_progress",
            }),
          ],
        }),
      ],
      target: [
        makeAuthorSection({
          reportSectionId: alphaSectionId,
          reportId: targetReportId,
          authorId: leadAlphaId,
          status: "draft",
        }),
        makeAuthorSection({
          reportSectionId: betaSectionId,
          reportId: targetReportId,
          authorId: leadBetaId,
          status: "draft",
        }),
      ],
    });

    const service = createService(fake.repository);
    await service.executeCarryOver(sourceReportId, targetReportId);
    expect(fake.saveCarryOver).toHaveBeenCalledTimes(1);

    // Alpha confirms the carried row and submits their section while Beta stays draft.
    fake.mutateTarget((sections) =>
      sections.map((section) =>
        section.authorId === leadAlphaId
          ? {
              ...section,
              status: "submitted" as const,
              submittedAt: new Date("2026-12-17T11:00:00.000Z"),
              items: section.items.map((item) => ({ ...item, carriedOver: false })),
            }
          : section,
      ),
    );

    await expect(service.executeCarryOver(sourceReportId, targetReportId)).rejects.toBeInstanceOf(
      CarryOverDomainError,
    );
    expect(fake.saveCarryOver).toHaveBeenCalledTimes(1);
  });

  it("rejects replay after prior carry when Alpha submitted even if parent detached and unpublished source turned done", async () => {
    const alphaLineage = crypto.randomUUID();
    const fake = createStatefulRepo({
      source: [
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadAlphaId,
          status: "draft",
          items: [
            makeItem({
              stableId: alphaLineage,
              type: "current",
              workflowStatus: "in_progress",
            }),
          ],
        }),
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadBetaId,
          status: "draft",
          items: [
            makeItem({
              projectId: projectBetaId,
              type: "current",
              workflowStatus: "in_progress",
            }),
          ],
        }),
      ],
      target: [
        makeAuthorSection({
          reportSectionId: alphaSectionId,
          reportId: targetReportId,
          authorId: leadAlphaId,
          status: "draft",
        }),
        makeAuthorSection({
          reportSectionId: betaSectionId,
          reportId: targetReportId,
          authorId: leadBetaId,
          status: "draft",
        }),
      ],
    });

    const service = createService(fake.repository);
    await service.executeCarryOver(sourceReportId, targetReportId);
    expect(fake.saveCarryOver).toHaveBeenCalledTimes(1);

    // Mutate unpublished source item to done, detach Alpha's product, and submit Alpha.
    fake.mutateSource((sections) =>
      sections.map((section) =>
        section.authorId === leadAlphaId
          ? {
              ...section,
              items: section.items.map((item) => ({
                ...item,
                workflowStatus: "done" as const,
              })),
            }
          : section,
      ),
    );
    fake.mutateTarget((sections) =>
      sections.map((section) =>
        section.authorId === leadAlphaId
          ? {
              ...section,
              status: "submitted" as const,
              submittedAt: new Date("2026-12-17T12:00:00.000Z"),
              projects: [],
            }
          : section,
      ),
    );

    await expect(service.executeCarryOver(sourceReportId, targetReportId)).rejects.toBeInstanceOf(
      CarryOverDomainError,
    );
    expect(fake.saveCarryOver).toHaveBeenCalledTimes(1);
  });

  it("rejects a fresh run when Alpha's eligible lineage already exists in Alpha's submitted target", async () => {
    const sharedLineage = crypto.randomUUID();
    const fake = createStatefulRepo({
      source: [
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadAlphaId,
          status: "submitted",
          items: [
            makeItem({
              stableId: sharedLineage,
              type: "current",
              workflowStatus: "in_progress",
            }),
          ],
        }),
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadBetaId,
          status: "submitted",
          items: [
            makeItem({
              projectId: projectBetaId,
              type: "current",
              workflowStatus: "in_progress",
            }),
          ],
        }),
      ],
      target: [
        makeAuthorSection({
          reportSectionId: alphaSectionId,
          reportId: targetReportId,
          authorId: leadAlphaId,
          status: "submitted",
          items: [
            makeItem({
              stableId: sharedLineage,
              type: "current",
              workflowStatus: "in_progress",
              carriedOver: false,
            }),
          ],
        }),
        makeAuthorSection({
          reportSectionId: betaSectionId,
          reportId: targetReportId,
          authorId: leadBetaId,
          status: "draft",
        }),
      ],
    });

    await expect(
      createService(fake.repository).executeCarryOver(sourceReportId, targetReportId),
    ).rejects.toBeInstanceOf(CarryOverDomainError);
    expect(fake.saveCarryOver).not.toHaveBeenCalled();
    expect(fake.executionCount()).toBe(0);
  });
});

describe("CarryOverService — zero-participant fail-closed and duplicate-author invariants", () => {
  it("fails closed with CarryOverDomainError when all matched authors have 0 eligible rows and all targets are submitted", async () => {
    const fake = createStatefulRepo({
      source: [
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadAlphaId,
          status: "submitted",
          items: [makeItem({ type: "current", workflowStatus: "done" })],
        }),
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadBetaId,
          status: "submitted",
          decisions: [
            makeDecision({
              productId: projectBetaId,
              resolvedAt: new Date("2026-12-12T10:00:00.000Z"),
            }),
          ],
        }),
      ],
      target: [
        makeAuthorSection({
          reportSectionId: alphaSectionId,
          reportId: targetReportId,
          authorId: leadAlphaId,
          status: "submitted",
        }),
        makeAuthorSection({
          reportSectionId: betaSectionId,
          reportId: targetReportId,
          authorId: leadBetaId,
          status: "submitted",
        }),
      ],
    });

    await expect(
      createService(fake.repository).executeCarryOver(sourceReportId, targetReportId),
    ).rejects.toBeInstanceOf(CarryOverDomainError);
    expect(fake.saveCarryOver).not.toHaveBeenCalled();
    expect(fake.executionCount()).toBe(0);
  });

  it("rejects duplicate source sections for one author even when both hold zero eligible rows", async () => {
    const fake = createStatefulRepo({
      source: [
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadAlphaId,
          status: "submitted",
          items: [makeItem({ type: "current", workflowStatus: "done" })],
        }),
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadAlphaId,
          status: "submitted",
          items: [],
        }),
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadBetaId,
          status: "submitted",
          items: [
            makeItem({
              projectId: projectBetaId,
              type: "current",
              workflowStatus: "in_progress",
            }),
          ],
        }),
      ],
      target: [
        makeAuthorSection({
          reportSectionId: alphaSectionId,
          reportId: targetReportId,
          authorId: leadAlphaId,
          status: "draft",
        }),
        makeAuthorSection({
          reportSectionId: betaSectionId,
          reportId: targetReportId,
          authorId: leadBetaId,
          status: "draft",
        }),
      ],
    });

    await expect(
      createService(fake.repository).executeCarryOver(sourceReportId, targetReportId),
    ).rejects.toThrow(CarryOverDomainError);
    expect(fake.saveCarryOver).not.toHaveBeenCalled();
    expect(fake.executionCount()).toBe(0);
  });
});
