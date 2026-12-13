import type {
  CarryOverExecution,
  CarryOverRecord,
  ReportSectionReadModel,
} from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { ReportSectionNotFoundError } from "../report-sections/index.js";
import { writeCarryOver } from "./carry-over.write-transaction";

const sourceReportId = "22222222-2222-4222-8222-222222222222";
const targetReportId = "55555555-5555-4555-8555-555555555555";
const projectId = "44444444-4444-4444-8444-444444444444";
const ownerGroupId = "99999999-9999-4999-8999-999999999999";
const stageId = "12341234-1234-4234-8234-123412341234";
const sectionAId = "11111111-1111-4111-8111-111111111111";
const sectionBId = "11111111-1111-4111-8111-222222222222";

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

const _existingExecution = {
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

function attachedProject(
  id: string = projectId,
): ReportSectionReadModel["projects"][number] {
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
    submittedAt:
      status === "submitted" ? new Date("2026-05-05T09:30:00.000Z") : null,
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

function itemCarryRecord(
  item: Item,
  id = "27272727-2727-4727-8727-272727272727",
): CarryOverRecord {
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
          stageAssignments: [
            { stageId, stage: { name: "Development", sortOrder: 0 } },
          ],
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
  readonly existing?: typeof _existingExecution | null;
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
      .mockResolvedValueOnce(
        currentSections.map((section) => ({ id: section.reportSectionId })),
      ),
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

describe("writeCarryOver — fresh writes and section versions", () => {
  it("writes no rows, records, or revision when every planned parent detached", async () => {
    const detachedItem = carriedItem({
      id: "61616161-6161-4161-8161-616161616161",
      stableId: "62626262-6262-4262-8262-626262626262",
      text: "Clone on the detached product",
    });
    const detachedDecision = carriedDecision({
      id: "63636363-6363-4363-8363-636363636363",
      stableId: "64646464-6464-4464-8464-646464646464",
      text: "Decision clone on the detached product",
    });
    const stalePlanned = targetSection({
      projects: [attachedProject()],
      items: [detachedItem],
      decisions: [detachedDecision],
    });
    const current = targetSection();
    const tx = createTransaction({
      currentSections: [current],
      // Queued counts keep a removed membership guard failing on the no-write
      // assertions, not on an unstubbed createMany returning undefined.
      itemInsertCounts: [1],
      decisionInsertCounts: [1],
    });

    const result = await writeCarryOver(
      tx as never,
      execution,
      [
        itemCarryRecord(detachedItem, "65656565-6565-4656-8565-656565656565"),
        decisionCarryRecord(
          detachedDecision,
          "67676767-6767-4767-8767-676767676767",
        ),
      ],
      [stalePlanned],
    );

    expect(tx.item.createMany).not.toHaveBeenCalled();
    expect(tx.decision.createMany).not.toHaveBeenCalled();
    expect(tx.carryOverRecord.createMany).not.toHaveBeenCalled();
    expect(tx.reportSection.update).not.toHaveBeenCalled();
    expect(result.execution).toMatchObject({
      carriedItemCount: 0,
      carriedDecisionCount: 0,
    });
    expect(result.records).toEqual([]);
    expect(result.targetSection.items).toEqual([]);
    expect(result.targetSection.decisions).toEqual([]);
  });

  it("increments only matched sections with actual inserts", async () => {
    const sectionAItem = carriedItem();
    const sectionBItem = carriedItem({
      id: "70707070-7070-4070-8070-707070707070",
      stableId: "80808080-8080-4080-8080-808080808080",
    });
    const currentA = targetSection({
      id: sectionAId,
      projects: [attachedProject()],
    });
    const currentB = targetSection({
      id: sectionBId,
      projects: [attachedProject()],
    });
    const plannedA = targetSection({ id: sectionAId, items: [sectionAItem] });
    const plannedB = targetSection({ id: sectionBId, items: [sectionBItem] });
    const tx = createTransaction({
      currentSections: [currentA, currentB],
      readbackSections: [
        targetSection({ id: sectionAId, version: 2, items: [sectionAItem] }),
        currentB,
      ],
      itemInsertCounts: [1, 0],
    });

    await writeCarryOver(
      tx as never,
      execution,
      [
        itemCarryRecord(sectionAItem),
        itemCarryRecord(sectionBItem, "31313131-3131-4131-8131-313131313131"),
      ],
      [plannedA, plannedB],
    );

    expect(tx.reportSection.update).toHaveBeenCalledTimes(1);
    expect(tx.reportSection.update).toHaveBeenCalledWith({
      where: { id: sectionAId },
      data: { version: { increment: 1 } },
    });
  });

  it.each([
    {
      name: "empty plan",
      current: targetSection(),
      planned: targetSection(),
      records: [],
    },
    {
      name: "fully deduplicated plan",
      current: targetSection({
        items: [carriedItem()],
        projects: [attachedProject()],
      }),
      planned: targetSection({
        items: [carriedItem({ id: "90909090-9090-4090-8090-909090909090" })],
      }),
      records: [
        itemCarryRecord(
          carriedItem({ id: "90909090-9090-4090-8090-909090909090" }),
        ),
      ],
    },
  ])(
    "leaves the version unchanged for a $name",
    async ({ current, planned, records }) => {
      const tx = createTransaction({
        currentSections: [current],
        readbackSections: [current],
        itemInsertCounts: current.items.length === 0 ? [] : [0],
      });

      const result = await writeCarryOver(tx as never, execution, records, [
        planned,
      ]);

      expect(tx.reportSection.update).not.toHaveBeenCalled();
      expect(result.targetSection.version).toBe(current.version);
    },
  );
});

describe("writeCarryOver — scheduled dual-state interleaving", () => {
  it("rejects a legacy-looking target after archive/unarchive leaves periodState scheduled", async () => {
    const tx = {
      $queryRaw: vi.fn().mockResolvedValueOnce([
        {
          ...editableReportLock,
          periodState: "scheduled",
        },
      ]),
      reportSection: {
        findMany: vi.fn(),
        update: vi.fn(),
      },
      carryOverExecution: {
        findFirst: vi.fn(),
        create: vi.fn(),
      },
      carryOverRecord: {
        findMany: vi.fn(),
        createMany: vi.fn(),
      },
      item: { createMany: vi.fn() },
      decision: { findMany: vi.fn(), createMany: vi.fn() },
    };

    await expect(
      writeCarryOver(tx as never, execution, [], [targetSection()]),
    ).rejects.toThrow("Carry-over target period is no longer editable.");
    expect(tx.reportSection.findMany).not.toHaveBeenCalled();
    expect(tx.carryOverExecution.create).not.toHaveBeenCalled();
    expect(tx.carryOverRecord.createMany).not.toHaveBeenCalled();
    expect(tx.item.createMany).not.toHaveBeenCalled();
    expect(tx.decision.createMany).not.toHaveBeenCalled();
    expect(tx.reportSection.update).not.toHaveBeenCalled();
  });
});

describe("writeCarryOver — empty locked target re-read", () => {
  it("throws ReportSectionNotFoundError and writes nothing when the planned targets vanished", async () => {
    const tx = createTransaction({ currentSections: [] });

    await expect(
      writeCarryOver(tx as never, execution, [], [targetSection()]),
    ).rejects.toBeInstanceOf(ReportSectionNotFoundError);

    expect(tx.carryOverExecution.findFirst).not.toHaveBeenCalled();
    expect(tx.carryOverExecution.create).not.toHaveBeenCalled();
    expect(tx.carryOverRecord.createMany).not.toHaveBeenCalled();
    expect(tx.item.createMany).not.toHaveBeenCalled();
    expect(tx.decision.createMany).not.toHaveBeenCalled();
    expect(tx.reportSection.update).not.toHaveBeenCalled();
  });
});
