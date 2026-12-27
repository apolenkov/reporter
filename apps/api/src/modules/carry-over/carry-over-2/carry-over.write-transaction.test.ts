import type {
  CarryOverExecution,
  CarryOverRecord,
  ReportSectionReadModel,
} from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { writeCarryOver } from "./carry-over.write-transaction";

const sourceReportId = "22222222-2222-4222-8222-222222222222";
const targetReportId = "55555555-5555-4555-8555-555555555555";
const projectId = "44444444-4444-4444-8444-444444444444";
const ownerGroupId = "99999999-9999-4999-8999-999999999999";
const stageId = "12341234-1234-4234-8234-123412341234";
const sectionAId = "11111111-1111-4111-8111-111111111111";

const execution: CarryOverExecution = {
  id: "aaaa0000-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  sourceReportId,
  targetReportId,
  dedupeKey: `${sourceReportId}:${targetReportId}`,
  status: "completed",
  startedAt: new Date("2026-05-04T09:30:00.000Z"),
  completedAt: new Date("2026-05-04T09:30:00.000Z"),
  carriedItemCount: 1,
  carriedDecisionCount: 1,
};

const existingExecution = {
  id: "bbbb0000-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  sourceReportId,
  targetReportId,
  dedupeKey: execution.dedupeKey,
  status: "completed",
  createdAt: new Date("2026-05-04T09:30:00.000Z"),
  updatedAt: new Date("2026-05-04T09:30:00.000Z"),
};

const editableReportLock = {
  id: targetReportId,
  status: "draft",
  periodState: "open",
  periodStatus: "open",
  archived: false,
  autoPublished: false,
  autoArchived: false,
  publishedAt: null,
  publishedById: null,
  reopenedAt: null,
};

type Item = ReportSectionReadModel["items"][number];
type Decision = ReportSectionReadModel["decisions"][number];

function carriedItem({
  id = "cccc0000-cccc-4ccc-8ccc-cccccccccccc",
  stableId = "dddd0000-dddd-4ddd-8ddd-dddddddddddd",
  text = "Carried item",
}: {
  readonly id?: string;
  readonly stableId?: string;
  readonly text?: string;
} = {}): Item {
  return {
    id,
    stableId,
    projectId,
    type: "current",
    text,
    tag: "feature",
    workflowStatus: "planned",
    carriedOver: true,
    priorityRank: null,
    pausedReason: null,
    nextStepText: null,
    stageNames: ["Development"],
  };
}

function carriedDecision({
  id = "eeee0000-eeee-4eee-8eee-eeeeeeeeeeee",
  stableId = "ffff0000-ffff-4fff-8fff-ffffffffffff",
  text = "Carried decision",
  resolvedAt = null,
}: {
  readonly id?: string;
  readonly stableId?: string;
  readonly text?: string;
  readonly resolvedAt?: Date | null;
} = {}): Decision {
  return {
    id,
    stableId,
    productId: projectId,
    text,
    owner: "Lead",
    deadline: null,
    impact: "Needs a decision",
    resolvedAt,
    stageNames: ["Development"],
  };
}

function attachedProject(id: string = projectId): ReportSectionReadModel["projects"][number] {
  return {
    projectId: id,
    projectName: "Product",
    trafficLight: null,
    ownedStages: [],
    stageSet: [],
    ownerGroupId,
  };
}

function targetSection({
  id = sectionAId,
  version = 1,
  status = "draft",
  items = [],
  decisions = [],
  projects = [],
  activities = [],
}: {
  readonly id?: string;
  readonly version?: number;
  readonly status?: "draft" | "submitted";
  readonly items?: readonly Item[];
  readonly decisions?: readonly Decision[];
  readonly projects?: readonly ReportSectionReadModel["projects"][number][];
  readonly activities?: readonly ReportSectionReadModel["activities"][number][];
} = {}): ReportSectionReadModel {
  return {
    reportSectionId: id,
    reportId: targetReportId,
    authorId: "33333333-3333-4333-8333-333333333333",
    authorName: "Lead",
    authorRole: "lead",
    version,
    status,
    submittedAt: status === "submitted" ? new Date("2026-05-05T09:30:00.000Z") : null,
    late: false,
    projects,
    referencedProjects: [],
    items,
    risks: [],
    decisions,
    activities,
    reviews: [],
  };
}

function requireRowId(id: string | undefined): string {
  if (id === undefined) throw new Error("test row requires an id");
  return id;
}

function itemCarryRecord(item: Item, id = "27272727-2727-4727-8727-272727272727"): CarryOverRecord {
  return {
    id,
    sourceReportId,
    targetReportId,
    sourceItemId: "28282828-2828-4828-8828-282828282828",
    targetItemId: requireRowId(item.id),
    sourceDecisionId: null,
    targetDecisionId: null,
    status: "completed",
    carriedAt: execution.completedAt,
  };
}

function decisionCarryRecord(
  decision: Decision,
  id = "29292929-2929-4929-8929-292929292929",
): CarryOverRecord {
  return {
    id,
    sourceReportId,
    targetReportId,
    sourceItemId: null,
    targetItemId: null,
    sourceDecisionId: "30303030-3030-4030-8030-303030303030",
    targetDecisionId: requireRowId(decision.id),
    status: "completed",
    carriedAt: execution.completedAt,
  };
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
      // Section projects derive from the author's stage assignments; one
      // assignment per attached product reproduces that relation.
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
    activityStatuses: section.activities.map((activity) => ({
      activityId: activity.activityId,
      status: activity.status,
      note: activity.note ?? null,
      titleOverride: activity.titleOverride ?? null,
      activity: {
        name: activity.activityName,
        jiraAccounts: [...activity.jiraAccounts],
        activityProducts: activity.linkedProducts.map((link) => ({
          product: { id: link.productId, name: link.productName },
        })),
      },
    })),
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

function createTransaction({
  currentSections,
  readbackSections = currentSections,
  existing = null,
  existingRecords = [],
  itemInsertCounts = [],
  decisionInsertCounts = [],
}: {
  readonly currentSections: readonly ReportSectionReadModel[];
  readonly readbackSections?: readonly ReportSectionReadModel[];
  readonly existing?: typeof existingExecution | null;
  readonly existingRecords?: readonly Record<string, unknown>[];
  readonly itemInsertCounts?: readonly number[];
  readonly decisionInsertCounts?: readonly number[];
}) {
  const itemCreateMany = vi.fn();
  for (const count of itemInsertCounts) {
    itemCreateMany.mockResolvedValueOnce({ count });
  }
  const decisionCreateMany = vi.fn();
  for (const count of decisionInsertCounts) {
    decisionCreateMany.mockResolvedValueOnce({ count });
  }

  return {
    $queryRaw: vi
      .fn()
      .mockResolvedValueOnce([editableReportLock])
      .mockResolvedValueOnce(currentSections.map((section) => ({ id: section.reportSectionId }))),
    reportSection: {
      findMany: vi
        .fn()
        .mockResolvedValueOnce(currentSections.map(prismaSectionRow))
        .mockResolvedValue(readbackSections.map(prismaSectionRow)),
      update: vi.fn().mockResolvedValue({}),
    },
    carryOverExecution: {
      findFirst: vi.fn().mockResolvedValue(existing),
      create: vi.fn().mockResolvedValue({}),
    },
    carryOverRecord: {
      findMany: vi.fn().mockResolvedValue(existingRecords),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
    },
    item: { createMany: itemCreateMany },
    decision: {
      findMany: vi.fn().mockResolvedValue([]),
      createMany: decisionCreateMany,
    },
  };
}

describe("writeCarryOver — replay of a completed execution", () => {
  it("returns only the winner's persisted rows before merging the loser plan", async () => {
    const resolvedAt = new Date("2026-05-05T09:30:00.000Z");
    const winnerDecision = carriedDecision({
      id: "10101010-1010-4010-8010-101010101010",
      text: "Winner persisted decision",
      resolvedAt,
    });
    const current = targetSection({ decisions: [winnerDecision] });
    const loserPlan = targetSection({
      items: [
        carriedItem({
          id: "20202020-2020-4020-8020-202020202020",
          stableId: "30303030-3030-4030-8030-303030303030",
          text: "Loser-only phantom item",
        }),
      ],
      decisions: [
        carriedDecision({
          id: "40404040-4040-4040-8040-404040404040",
          stableId: requireRowId(winnerDecision.stableId),
          text: "Loser clone of winner lineage",
        }),
      ],
    });
    const winnerRecord = {
      id: "50505050-5050-4050-8050-505050505050",
      executionId: existingExecution.id,
      sourceItemId: null,
      sourceDecisionId: "60606060-6060-4060-8060-606060606060",
      targetItemId: null,
      targetDecisionId: winnerDecision.id,
      recordType: "decision",
      createdAt: new Date("2026-05-04T09:30:00.000Z"),
    };
    const tx = createTransaction({
      currentSections: [current],
      existing: existingExecution,
      existingRecords: [winnerRecord],
    });

    const result = await writeCarryOver(tx as never, execution, {
      records: [],
      targetSections: [loserPlan],
    });

    expect(result.execution.id).toBe(existingExecution.id);
    expect(result.records.map((record) => record.id)).toEqual([winnerRecord.id]);
    expect(result.targetSection.items).toEqual([]);
    expect(result.targetSection.decisions).toEqual([
      expect.objectContaining({
        id: winnerDecision.id,
        text: winnerDecision.text,
        resolvedAt,
      }),
    ]);
    expect(tx.carryOverExecution.create).not.toHaveBeenCalled();
    expect(tx.item.createMany).not.toHaveBeenCalled();
    expect(tx.decision.createMany).not.toHaveBeenCalled();
    expect(tx.reportSection.update).not.toHaveBeenCalled();
  });

  it("keeps the submitted gate ahead of replay resolution", async () => {
    const tx = createTransaction({
      currentSections: [targetSection({ status: "submitted" })],
      existing: existingExecution,
    });

    await expect(
      writeCarryOver(tx as never, execution, { records: [], targetSections: [targetSection()] }),
    ).rejects.toThrow("Carry-over cannot overwrite a submitted target section.");
    expect(tx.carryOverExecution.findFirst).not.toHaveBeenCalled();
    expect(tx.reportSection.update).not.toHaveBeenCalled();
  });
});

describe("writeCarryOver — fresh writes and section versions", () => {
  it("increments once for item and decision inserts and returns the readback", async () => {
    const item = carriedItem();
    const decision = carriedDecision();
    const current = targetSection({ projects: [attachedProject()] });
    const planned = targetSection({ items: [item], decisions: [decision] });
    const persisted = targetSection({
      version: 2,
      items: [item],
      decisions: [decision],
    });
    const tx = createTransaction({
      currentSections: [current],
      readbackSections: [persisted],
      itemInsertCounts: [1],
      decisionInsertCounts: [1],
    });

    const result = await writeCarryOver(tx as never, execution, {
      records: [itemCarryRecord(item), decisionCarryRecord(decision)],
      targetSections: [planned],
    });

    expect(tx.reportSection.update).toHaveBeenCalledExactlyOnceWith({
      where: { id: sectionAId },
      data: { version: { increment: 1 } },
    });
    expect(tx.reportSection.findMany).toHaveBeenCalledTimes(2);
    expect(result.targetSection).toMatchObject({
      reportSectionId: sectionAId,
      version: 2,
      items: [{ id: item.id, stableId: item.stableId }],
      decisions: [{ id: decision.id, stableId: decision.stableId }],
    });
  });

  it("does not resurrect target rows deleted while carry-over waited for the section lock", async () => {
    const deletedPriorCarriedItem = carriedItem({
      id: "12121212-1212-4212-8212-121212121212",
      stableId: "13131313-1313-4313-8313-131313131313",
      text: "Prior carried item deleted by draft save",
    });
    const deletedDecision = carriedDecision({
      id: "14141414-1414-4414-8414-141414141414",
      stableId: "15151515-1515-4515-8515-151515151515",
      text: "Decision deleted by draft save",
    });
    const intendedItemClone = carriedItem({
      id: "16161616-1616-4616-8616-161616161616",
      stableId: "17171717-1717-4717-8717-171717171717",
      text: "New carried item",
    });
    const intendedDecisionClone = carriedDecision({
      id: "18181818-1818-4818-8818-181818181818",
      stableId: "19191919-1919-4919-8919-191919191919",
      text: "New carried decision",
    });
    const freshCurrentEdit: Item = {
      ...carriedItem({
        id: "20202020-2020-4020-8020-202020202020",
        stableId: "21212121-2121-4121-8121-212121212121",
        text: "Fresh edit committed before the carry-over lock",
      }),
      carriedOver: false,
    };
    const stalePlannedTarget = targetSection({
      version: 4,
      items: [deletedPriorCarriedItem, intendedItemClone],
      decisions: [deletedDecision, intendedDecisionClone],
    });
    const freshLockedTarget = targetSection({
      version: 5,
      items: [freshCurrentEdit],
      projects: [attachedProject()],
    });
    const persisted = targetSection({
      version: 6,
      items: [freshCurrentEdit, intendedItemClone],
      decisions: [intendedDecisionClone],
    });
    const records = [
      itemCarryRecord(intendedItemClone, "23232323-2323-4323-8323-232323232323"),
      decisionCarryRecord(intendedDecisionClone, "25252525-2525-4525-8525-252525252525"),
    ];
    const tx = createTransaction({
      currentSections: [freshLockedTarget],
      readbackSections: [persisted],
      itemInsertCounts: [1],
      decisionInsertCounts: [1],
    });

    const result = await writeCarryOver(tx as never, execution, {
      records,
      targetSections: [stalePlannedTarget],
    });

    expect(tx.item.createMany).toHaveBeenCalledExactlyOnceWith({
      data: [
        expect.objectContaining({
          id: intendedItemClone.id,
          stableId: intendedItemClone.stableId,
        }),
      ],
      skipDuplicates: true,
    });
    expect(tx.decision.createMany).toHaveBeenCalledExactlyOnceWith({
      data: [
        expect.objectContaining({
          id: intendedDecisionClone.id,
          stableId: intendedDecisionClone.stableId,
        }),
      ],
      skipDuplicates: true,
    });
    expect(result.targetSection).toMatchObject({
      version: 6,
      // Records keep the order in which they were first written.
      items: [
        { id: intendedItemClone.id, text: intendedItemClone.text },
        { id: freshCurrentEdit.id, text: freshCurrentEdit.text },
      ],
      decisions: [
        {
          id: intendedDecisionClone.id,
          text: intendedDecisionClone.text,
        },
      ],
    });
    expect(result.targetSection.items).not.toContainEqual(
      expect.objectContaining({ id: deletedPriorCarriedItem.id }),
    );
    expect(result.targetSection.decisions).not.toContainEqual(
      expect.objectContaining({ id: deletedDecision.id }),
    );
  });
});
