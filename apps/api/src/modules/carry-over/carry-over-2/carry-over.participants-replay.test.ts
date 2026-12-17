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

function createRecordAwareRepo(input: {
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
    findExecutionWithRecordsByDedupeKey: (key) =>
      Promise.resolve(structuredClone(executions.get(key) ?? null)),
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

describe("CarryOverService — record-aware replay, fail-closed attribution, and draft anchors", () => {
  it("replays a D2 carry-over idempotently without touching empty submitted Alpha", async () => {
    const betaItemLineage = crypto.randomUUID();
    const betaDecisionLineage = crypto.randomUUID();
    const fake = createRecordAwareRepo({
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
          items: [
            makeItem({
              stableId: betaItemLineage,
              projectId: projectBetaId,
              type: "current",
              workflowStatus: "in_progress",
            }),
          ],
          decisions: [
            makeDecision({
              stableId: betaDecisionLineage,
              productId: projectBetaId,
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
    const service = new CarryOverService(fake.repository, createNullLogger());

    const first = await service.executeCarryOver(sourceReportId, targetReportId);
    const replay = await service.executeCarryOver(sourceReportId, targetReportId);

    expect(replay.execution.id).toBe(first.execution.id);
    expect(fake.saveCarryOver).toHaveBeenCalledTimes(2);
    expect(fake.savedTargetSnapshots[0]?.map((section) => section.authorId)).toEqual([leadBetaId]);
    expect(fake.savedTargetSnapshots[1]?.map((section) => section.authorId)).toEqual([leadBetaId]);
    expect(fake.getTarget(leadAlphaId)?.version).toBe(3);
  });

  it.each(["done item", "removed section"] as const)(
    "rejects replay for submitted Alpha via prior records after a source change: %s",
    async (change) => {
      const fake = createRecordAwareRepo({
        source: [
          makeAuthorSection({
            reportId: sourceReportId,
            authorId: leadAlphaId,
            status: "draft",
            items: [makeItem({ type: "current", workflowStatus: "in_progress" })],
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
      const service = new CarryOverService(fake.repository, createNullLogger());

      await service.executeCarryOver(sourceReportId, targetReportId);
      fake.mutateSource((sections) =>
        sections.map((section) =>
          section.authorId === leadAlphaId
            ? {
                ...section,
                items: section.items.map((item) => ({ ...item, workflowStatus: "done" as const })),
              }
            : section,
        ),
      );
      if (change === "removed section") {
        fake.mutateSource((sections) =>
          sections.filter((section) => section.authorId !== leadAlphaId),
        );
      }
      fake.mutateTarget((sections) =>
        sections.map((section) =>
          section.authorId === leadAlphaId
            ? { ...section, status: "submitted" as const, projects: [] }
            : section,
        ),
      );

      await expect(service.executeCarryOver(sourceReportId, targetReportId)).rejects.toBeInstanceOf(
        CarryOverDomainError,
      );
      expect(fake.saveCarryOver).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["row", "section"] as const)(
    "fails closed after deleting the source %s and carried item",
    async (removed) => {
      const fake = createRecordAwareRepo({
        source: [
          makeAuthorSection({
            reportId: sourceReportId,
            authorId: leadAlphaId,
            status: "draft",
            items: [makeItem({ type: "current", workflowStatus: "in_progress" })],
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
      const service = new CarryOverService(fake.repository, createNullLogger());

      await service.executeCarryOver(sourceReportId, targetReportId);
      // Delete both Alpha's unpublished source row and Alpha's carried target row, then submit Alpha.
      if (removed === "section") {
        fake.mutateSource((sections) =>
          sections.filter((section) => section.authorId !== leadAlphaId),
        );
      } else {
        fake.mutateSource((sections) =>
          sections.map((section) =>
            section.authorId === leadAlphaId ? { ...section, items: [] } : section,
          ),
        );
      }
      fake.mutateTarget((sections) =>
        sections.map((section) =>
          section.authorId === leadAlphaId
            ? { ...section, status: "submitted" as const, items: [] }
            : section,
        ),
      );

      await expect(service.executeCarryOver(sourceReportId, targetReportId)).rejects.toBeInstanceOf(
        CarryOverDomainError,
      );
      expect(fake.saveCarryOver).toHaveBeenCalledTimes(1);
    },
  );

  it("fails closed on replay when a prior decision record becomes unattributable after double delete", async () => {
    const fake = createRecordAwareRepo({
      source: [
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadAlphaId,
          status: "draft",
          decisions: [makeDecision({ productId: projectAlphaId, resolvedAt: null })],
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
    const service = new CarryOverService(fake.repository, createNullLogger());

    await service.executeCarryOver(sourceReportId, targetReportId);
    fake.mutateSource((sections) =>
      sections.map((section) =>
        section.authorId === leadAlphaId ? { ...section, decisions: [] } : section,
      ),
    );
    fake.mutateTarget((sections) =>
      sections.map((section) =>
        section.authorId === leadAlphaId
          ? { ...section, status: "submitted" as const, decisions: [] }
          : section,
      ),
    );

    await expect(service.executeCarryOver(sourceReportId, targetReportId)).rejects.toBeInstanceOf(
      CarryOverDomainError,
    );
    expect(fake.saveCarryOver).toHaveBeenCalledTimes(1);
  });

  it("anchors a zero-participant run on matched draft targets and leaves submitted Alpha untouched", async () => {
    const fake = createRecordAwareRepo({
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
          version: 4,
        }),
        makeAuthorSection({
          reportSectionId: betaSectionId,
          reportId: targetReportId,
          authorId: leadBetaId,
          status: "draft",
          version: 2,
        }),
      ],
    });

    const result = await new CarryOverService(fake.repository, createNullLogger()).executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    expect(result.execution).toMatchObject({ carriedItemCount: 0, carriedDecisionCount: 0 });
    expect(result.records).toEqual([]);
    expect(fake.savedTargetSnapshots[0]?.map((section) => section.authorId)).toEqual([leadBetaId]);
    expect(fake.getTarget(leadBetaId)?.version).toBe(2);
    expect(fake.getTarget(leadAlphaId)?.version).toBe(4);
  });

  it("rejects a fresh run when Alpha's unresolved decision lineage already exists in submitted Alpha", async () => {
    const sharedDecisionLineage = crypto.randomUUID();
    const fake = createRecordAwareRepo({
      source: [
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadAlphaId,
          status: "submitted",
          decisions: [
            makeDecision({
              stableId: sharedDecisionLineage,
              productId: projectAlphaId,
              resolvedAt: null,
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
          decisions: [
            makeDecision({
              stableId: sharedDecisionLineage,
              productId: projectAlphaId,
              resolvedAt: null,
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
      new CarryOverService(fake.repository, createNullLogger()).executeCarryOver(
        sourceReportId,
        targetReportId,
      ),
    ).rejects.toBeInstanceOf(CarryOverDomainError);
    expect(fake.saveCarryOver).not.toHaveBeenCalled();
  });
});
