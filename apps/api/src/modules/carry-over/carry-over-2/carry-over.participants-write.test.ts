import {
  type CarryOverExecution,
  type CarryOverRecord,
  type ReportSectionReadModel,
} from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger/logger";
import { leadAlphaId, sourceReportId, targetReportId } from "../carry-over.contract.fixtures";
import {
  alphaSectionId,
  betaSectionId,
  editableState,
  leadBetaId,
  makeAuthorSection,
  makeDecision,
  makeItem,
  ownerGroupId,
  projectBetaId,
} from "./carry-over.participants.fixtures";
import {
  CarryOverConflictError,
  type CarryOverRepository,
  CarryOverService,
} from "./carry-over.service";
import { writeCarryOver } from "./carry-over.write-transaction";

const stageId = "12341234-1234-4234-8234-123412341234";
const editableReportLock = {
  id: targetReportId,
  ...editableState,
};

function requireRowId(id: string | undefined): string {
  if (id === undefined) throw new Error("test row requires an id");
  return id;
}

function prismaSectionRow(section: ReportSectionReadModel) {
  return {
    id: section.reportSectionId,
    reportId: section.reportId,
    authorId: section.authorId,
    version: section.version,
    status: section.status,
    submittedAt: section.submittedAt,
    late: section.late,
    author: {
      id: section.authorId,
      name: section.authorName,
      role: section.authorRole,
      reportingGroupId: null,
      stageAssignments: section.projects.map((project) => ({
        projectId: project.projectId,
        stageId,
        stage: { name: "Development", sortOrder: 0 },
        project: {
          id: project.projectId,
          name: project.projectName,
          archived: false,
          stageAssignments: [{ stageId, stage: { name: "Development", sortOrder: 0 } }],
          groupProducts: [{ groupId: project.ownerGroupId ?? ownerGroupId }],
        },
      })),
    },
    projectStatuses: [],
    stageStatuses: [],
    activityStatuses: [],
    items: section.items.map((item) => ({
      id: requireRowId(item.id),
      stableId: requireRowId(item.stableId),
      reportSectionId: section.reportSectionId,
      projectId: item.projectId ?? null,
      activityId: item.activityId ?? null,
      type: item.type,
      text: item.text,
      tag: item.tag,
      workflowStatus: item.workflowStatus,
      carriedOver: item.carriedOver,
      priorityRank: item.priorityRank ?? null,
      pausedReason: item.pausedReason ?? null,
      nextStepText: item.nextStepText ?? null,
      resolution: item.resolution ?? null,
      stageNames: [...item.stageNames],
      project: item.projectId == null ? null : { name: "Product" },
      recordComments: [],
    })),
    risks: [],
    decisions: section.decisions.map((decision) => ({
      id: requireRowId(decision.id),
      stableId: requireRowId(decision.stableId),
      reportSectionId: section.reportSectionId,
      text: decision.text,
      owner: decision.owner,
      deadline: decision.deadline ?? null,
      impact: decision.impact,
      resolvedAt: decision.resolvedAt ?? null,
      stageNames: [...decision.stageNames],
      productId: decision.productId ?? null,
      activityId: decision.activityId ?? null,
      project: decision.productId == null ? null : { name: "Product" },
      recordComments: [],
    })),
    sectionReviews: [],
    itemOutcomeEvents: [],
  };
}

function createWriteTx(opts: {
  readonly currentSections: readonly ReportSectionReadModel[];
  readonly readbackSections?: readonly ReportSectionReadModel[];
  readonly existing?: {
    readonly id: string;
    readonly sourceReportId: string;
    readonly targetReportId: string;
    readonly dedupeKey: string;
    readonly status: string;
    readonly createdAt: Date;
    readonly updatedAt: Date;
  } | null;
  readonly existingRecords?: readonly {
    readonly id: string;
    readonly executionId: string;
    readonly sourceItemId: string | null;
    readonly sourceDecisionId: string | null;
    readonly targetItemId: string | null;
    readonly targetDecisionId: string | null;
    readonly recordType: string;
    readonly createdAt: Date;
  }[];
  readonly itemInsertCounts?: readonly number[];
  readonly decisionInsertCounts?: readonly number[];
}) {
  const itemCreateMany = vi.fn();
  for (const count of opts.itemInsertCounts ?? []) {
    itemCreateMany.mockResolvedValueOnce({ count });
  }
  const decisionCreateMany = vi.fn();
  for (const count of opts.decisionInsertCounts ?? []) {
    decisionCreateMany.mockResolvedValueOnce({ count });
  }
  const readback = opts.readbackSections ?? opts.currentSections;

  return {
    $queryRaw: vi
      .fn()
      .mockResolvedValueOnce([editableReportLock])
      .mockResolvedValueOnce(
        opts.currentSections.map((section) => ({ id: section.reportSectionId })),
      ),
    reportSection: {
      count: vi.fn().mockResolvedValue(0),
      findMany: vi
        .fn()
        .mockResolvedValueOnce(opts.currentSections.map(prismaSectionRow))
        .mockResolvedValue(readback.map(prismaSectionRow)),
      update: vi.fn().mockResolvedValue({}),
    },
    carryOverExecution: {
      findFirst: vi.fn().mockResolvedValue(opts.existing ?? null),
      create: vi.fn().mockResolvedValue({}),
    },
    carryOverRecord: {
      findMany: vi.fn().mockResolvedValue(opts.existingRecords ?? []),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    item: { createMany: itemCreateMany },
    decision: {
      findMany: vi.fn().mockResolvedValue([]),
      createMany: decisionCreateMany,
    },
  };
}

function makeExecution(counts: { readonly items: number; readonly decisions: number }) {
  const now = new Date("2026-12-17T20:00:00.000Z");
  return {
    id: crypto.randomUUID(),
    sourceReportId,
    targetReportId,
    dedupeKey: `${sourceReportId}:${targetReportId}`,
    status: "completed" as const,
    startedAt: now,
    completedAt: now,
    carriedItemCount: counts.items,
    carriedDecisionCount: counts.decisions,
  };
}

const betaDraft = {
  reportSectionId: betaSectionId,
  reportId: targetReportId,
  authorId: leadBetaId,
  status: "draft",
} as const;

// The flags choose which rows of the winning execution survive.
function replayFixture({
  known,
  locked,
  missing,
}: Record<"known" | "locked" | "missing", boolean>) {
  const execution = makeExecution({ items: 1, decisions: 0 });
  const winnerId = known ? execution.id : crypto.randomUUID();
  const item = makeItem({
    projectId: projectBetaId,
    type: "current",
    workflowStatus: "in_progress",
    carriedOver: locked,
  });
  const beta = makeAuthorSection({
    ...betaDraft,
    items: [item],
  });
  const alpha = makeAuthorSection({
    reportSectionId: alphaSectionId,
    reportId: targetReportId,
    authorId: leadAlphaId,
    status: "submitted",
  });
  const winnerRecord = {
    id: crypto.randomUUID(),
    executionId: winnerId,
    sourceItemId: crypto.randomUUID(),
    sourceDecisionId: null,
    targetItemId: locked ? requireRowId(item.id) : crypto.randomUUID(),
    targetDecisionId: null,
    recordType: "item",
    createdAt: execution.completedAt,
  };
  const gamma = makeAuthorSection({
    reportSectionId: crypto.randomUUID(),
    reportId: targetReportId,
    authorId: crypto.randomUUID(),
    status: "draft",
    items: [makeItem({ ...item, id: winnerRecord.targetItemId })],
  });
  const extra = known || locked ? [alpha] : [alpha, gamma];
  const tx = createWriteTx({
    currentSections: [beta],
    readbackSections: missing ? [] : extra,
    existing: {
      id: winnerId,
      sourceReportId,
      targetReportId,
      dedupeKey: execution.dedupeKey,
      status: "completed",
      createdAt: execution.startedAt,
      updatedAt: execution.completedAt,
    },
    existingRecords: [winnerRecord],
  });
  return { execution, winnerId, winnerRecord, beta, gamma, tx };
}

describe("writeCarryOver — race protection and section version invariants", () => {
  it("aborts with CarryOverConflictError and zero writes when participant Beta submits before the FOR UPDATE lock", async () => {
    const betaPlanned = makeAuthorSection({
      ...betaDraft,
      items: [
        makeItem({
          projectId: projectBetaId,
          type: "current",
          workflowStatus: "in_progress",
          carriedOver: true,
        }),
      ],
    });
    const betaLockedSubmitted = makeAuthorSection({
      reportSectionId: betaSectionId,
      reportId: targetReportId,
      authorId: leadBetaId,
      status: "submitted",
    });
    const tx = createWriteTx({ currentSections: [betaLockedSubmitted] });

    await expect(
      writeCarryOver(tx as never, makeExecution({ items: 1, decisions: 0 }), {
        records: [],
        targetSections: [betaPlanned],
      }),
    ).rejects.toBeInstanceOf(CarryOverConflictError);
    expect(tx.carryOverExecution.findFirst).not.toHaveBeenCalled();
    expect(tx.carryOverExecution.create).not.toHaveBeenCalled();
    expect(tx.carryOverRecord.createMany).not.toHaveBeenCalled();
    expect(tx.item.createMany).not.toHaveBeenCalled();
    expect(tx.decision.createMany).not.toHaveBeenCalled();
    expect(tx.reportSection.update).not.toHaveBeenCalled();
  });

  it("keeps the submitted gate ahead of replay resolution inside the write transaction", async () => {
    const lockedSubmitted = makeAuthorSection({
      reportSectionId: alphaSectionId,
      reportId: targetReportId,
      authorId: leadAlphaId,
      status: "submitted",
    });
    const execution = makeExecution({ items: 1, decisions: 0 });
    const tx = createWriteTx({
      currentSections: [lockedSubmitted],
      existing: {
        id: crypto.randomUUID(),
        sourceReportId,
        targetReportId,
        dedupeKey: execution.dedupeKey,
        status: "completed",
        createdAt: execution.startedAt,
        updatedAt: execution.completedAt,
      },
    });

    await expect(
      writeCarryOver(tx as never, execution, {
        records: [],
        targetSections: [
          makeAuthorSection({
            reportSectionId: alphaSectionId,
            reportId: targetReportId,
            authorId: leadAlphaId,
            status: "draft",
          }),
        ],
      }),
    ).rejects.toBeInstanceOf(CarryOverConflictError);
    expect(tx.carryOverExecution.findFirst).not.toHaveBeenCalled();
    expect(tx.reportSection.update).not.toHaveBeenCalled();
  });

  it("leaves section version unchanged on a 0/0 draft anchor write", async () => {
    const betaDraftAnchor = makeAuthorSection({
      ...betaDraft,
      version: 2,
    });
    const tx = createWriteTx({
      currentSections: [betaDraftAnchor],
      readbackSections: [betaDraftAnchor],
    });

    const result = await writeCarryOver(tx as never, makeExecution({ items: 0, decisions: 0 }), {
      records: [],
      targetSections: [betaDraftAnchor],
    });

    expect(tx.reportSection.update).not.toHaveBeenCalled();
    expect(tx.item.createMany).not.toHaveBeenCalled();
    expect(tx.decision.createMany).not.toHaveBeenCalled();
    expect(result.execution).toMatchObject({ carriedItemCount: 0, carriedDecisionCount: 0 });
    expect(result.targetSection.version).toBe(2);
  });

  it("increments version exactly once only for the participant receiving carried item and unresolved decision rows", async () => {
    const carriedBetaItem = makeItem({
      projectId: projectBetaId,
      type: "current",
      workflowStatus: "in_progress",
      carriedOver: true,
    });
    const carriedBetaDecision = makeDecision({
      productId: projectBetaId,
      resolvedAt: null,
    });
    const betaCurrent = makeAuthorSection({
      ...betaDraft,
      version: 1,
    });
    const betaPlanned = makeAuthorSection({
      ...betaDraft,
      version: 1,
      items: [carriedBetaItem],
      decisions: [carriedBetaDecision],
    });
    const betaPersisted = makeAuthorSection({
      ...betaDraft,
      version: 2,
      items: [carriedBetaItem],
      decisions: [carriedBetaDecision],
    });
    const execution = makeExecution({ items: 1, decisions: 1 });
    const records: CarryOverRecord[] = [
      {
        id: crypto.randomUUID(),
        sourceReportId,
        targetReportId,
        sourceItemId: crypto.randomUUID(),
        targetItemId: requireRowId(carriedBetaItem.id),
        sourceDecisionId: null,
        targetDecisionId: null,
        status: "completed",
        carriedAt: execution.completedAt,
      },
      {
        id: crypto.randomUUID(),
        sourceReportId,
        targetReportId,
        sourceItemId: null,
        targetItemId: null,
        sourceDecisionId: crypto.randomUUID(),
        targetDecisionId: requireRowId(carriedBetaDecision.id),
        status: "completed",
        carriedAt: execution.completedAt,
      },
    ];
    const tx = createWriteTx({
      currentSections: [betaCurrent],
      readbackSections: [betaPersisted],
      itemInsertCounts: [1],
      decisionInsertCounts: [1],
    });

    const result = await writeCarryOver(tx as never, execution, {
      records,
      targetSections: [betaPlanned],
    });

    expect(tx.reportSection.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: betaSectionId },
      data: { version: { increment: 1 } },
    });
    expect(result.execution).toMatchObject({ carriedItemCount: 1, carriedDecisionCount: 1 });
    expect(result.targetSection.version).toBe(2);
    expect(result.targetSection.decisions).toHaveLength(1);
    expect(result.targetSection.decisions[0]?.resolvedAt).toBeNull();
  });

  it("rejects T2 when T1 carried Alpha and Beta, Alpha's source turned done and Alpha submitted, and T2 locks only Beta", async () => {
    const winnerId = crypto.randomUUID();
    const now = new Date("2026-12-17T20:00:00.000Z");
    const alphaSourceItem = makeItem({ type: "current", workflowStatus: "done" });
    const betaSourceItem = makeItem({
      projectId: projectBetaId,
      type: "current",
      workflowStatus: "in_progress",
    });
    const alphaConfirmedTargetItem = makeItem({
      stableId: alphaSourceItem.stableId,
      type: "current",
      workflowStatus: "in_progress",
      carriedOver: false,
    });
    const betaCarriedTargetItem = makeItem({
      stableId: betaSourceItem.stableId,
      projectId: projectBetaId,
      type: "current",
      workflowStatus: "in_progress",
      carriedOver: true,
    });
    const alphaSubmittedTarget = makeAuthorSection({
      reportSectionId: alphaSectionId,
      reportId: targetReportId,
      authorId: leadAlphaId,
      status: "submitted",
      items: [alphaConfirmedTargetItem],
    });
    const betaDraftTarget = makeAuthorSection({
      ...betaDraft,
      items: [betaCarriedTargetItem],
    });
    const tx = createWriteTx({
      currentSections: [betaDraftTarget],
      existing: {
        id: winnerId,
        sourceReportId,
        targetReportId,
        dedupeKey: `${sourceReportId}:${targetReportId}`,
        status: "completed",
        createdAt: now,
        updatedAt: now,
      },
      existingRecords: [
        {
          id: crypto.randomUUID(),
          executionId: winnerId,
          sourceItemId: requireRowId(alphaSourceItem.id),
          sourceDecisionId: null,
          targetItemId: requireRowId(alphaConfirmedTargetItem.id),
          targetDecisionId: null,
          recordType: "item",
          createdAt: now,
        },
        {
          id: crypto.randomUUID(),
          executionId: winnerId,
          sourceItemId: requireRowId(betaSourceItem.id),
          sourceDecisionId: null,
          targetItemId: requireRowId(betaCarriedTargetItem.id),
          targetDecisionId: null,
          recordType: "item",
          createdAt: now,
        },
      ],
      readbackSections: [alphaSubmittedTarget],
    });
    const repository: CarryOverRepository = {
      findExecutionByDedupeKey: vi.fn().mockResolvedValue(null),
      findExecutionWithRecordsByDedupeKey: vi.fn().mockResolvedValue(null),
      getSourceSections: vi.fn().mockResolvedValue([
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadAlphaId,
          status: "draft",
          items: [alphaSourceItem],
        }),
        makeAuthorSection({
          reportId: sourceReportId,
          authorId: leadBetaId,
          status: "draft",
          items: [betaSourceItem],
        }),
      ]),
      getTargetSections: vi.fn().mockResolvedValue([alphaSubmittedTarget, betaDraftTarget]),
      findPreviousReportId: vi.fn().mockResolvedValue(sourceReportId),
      getTargetReportState: vi.fn().mockResolvedValue({ ...editableState }),
      saveCarryOver: (
        execution: CarryOverExecution,
        records: CarryOverRecord[],
        targetSections: ReportSectionReadModel[],
      ) => writeCarryOver(tx as never, execution, { records, targetSections }),
    };

    await expect(
      new CarryOverService(repository, createNullLogger()).executeCarryOver(
        sourceReportId,
        targetReportId,
      ),
    ).rejects.toBeInstanceOf(CarryOverConflictError);
    expect(tx.item.createMany).not.toHaveBeenCalled();
    expect(tx.decision.createMany).not.toHaveBeenCalled();
    expect(tx.carryOverExecution.create).not.toHaveBeenCalled();
    expect(tx.reportSection.update).not.toHaveBeenCalled();
  });

  it.each([
    ["known replay with a replaced row", [true, false, false], { reads: 1, onBeta: true }],
    [
      "concurrent winner with no surviving row in a draft-only report",
      [false, false, true],
      { reads: 2, onBeta: true },
    ],
    ["concurrent winner in locked draft", [false, true, false], { reads: 1, onBeta: true }],
    [
      "concurrent winner in another draft beside an unrelated submission",
      [false, false, false],
      { reads: 2, onBeta: false },
    ],
  ] as const)("resolves %s", async (_, [known, locked, missing], { reads, onBeta }) => {
    const { execution, winnerId, winnerRecord, beta, gamma, tx } = replayFixture({
      known,
      locked,
      missing,
    });
    const result = await writeCarryOver(tx as never, execution, {
      records: [],
      targetSections: [beta],
    });
    expect(result.execution.id).toBe(winnerId);
    expect(result.records.map((record) => record.id)).toEqual([winnerRecord.id]);
    expect(result.targetSection.reportSectionId).toBe(
      onBeta ? betaSectionId : gamma.reportSectionId,
    );
    if (!onBeta) {
      expect(result.targetSection.items.map((row) => row.id)).toContain(winnerRecord.targetItemId);
      expect(tx.reportSection.findMany.mock.lastCall?.[0]).toMatchObject({
        where: {
          reportId: targetReportId,
          OR: [
            { items: { some: { id: { in: [winnerRecord.targetItemId] } } } },
            { decisions: { some: { id: { in: [] } } } },
          ],
        },
      });
    }
    expect(tx.reportSection.findMany).toHaveBeenCalledTimes(reads);
    if (missing) {
      expect(tx.reportSection.count).toHaveBeenCalledWith({
        where: { reportId: targetReportId, status: "submitted" },
      });
      tx.reportSection.findMany.mockResolvedValue([prismaSectionRow(beta)]);
      tx.reportSection.count.mockResolvedValue(1);
      tx.$queryRaw
        .mockResolvedValueOnce([editableReportLock])
        .mockResolvedValueOnce([{ id: betaSectionId }]);
      await expect(
        writeCarryOver(tx as never, execution, { records: [], targetSections: [beta] }),
      ).rejects.toBeInstanceOf(CarryOverConflictError);
    }
    expect(tx.reportSection.update).not.toHaveBeenCalled();
  });
});
