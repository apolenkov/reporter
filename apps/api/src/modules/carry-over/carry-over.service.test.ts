import type {
  CarryOverExecution,
  CarryOverRecord,
  ReportSectionReadModel,
} from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../lib/logger";
import { expectDefined } from "../../test-utils/expect-defined.js";
import {
  CarryOverDomainError,
  type CarryOverRepository,
  CarryOverService,
} from "./carry-over.service";

const sourceReportId = "22222222-2222-4222-8222-222222222222";
const targetReportId = "55555555-5555-4555-8555-555555555555";
const unrelatedAuthorId = "66666666-6666-4666-8666-666666666666";

const sourceSection: ReportSectionReadModel = {
  reportSectionId: "11111111-1111-4111-8111-111111111111",
  reportId: sourceReportId,
  authorId: "33333333-3333-4333-8333-333333333333",
  authorName: "Lead 1",
  authorRole: "lead",
  version: 1,
  status: "submitted",
  submittedAt: new Date("2026-04-09T10:00:00.000Z"),
  late: false,
  projects: [
    {
      projectId: "44444444-4444-4444-8444-444444444444",
      projectName: "Project 1",
      trafficLight: "yellow",
      ownedStages: [],
      stageSet: [],
      ownerGroupId: null,
    },
  ],
  referencedProjects: [],
  items: [
    {
      id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      projectId: "44444444-4444-4444-8444-444444444444",
      type: "next",
      text: "Move this into next period",
      tag: "feature",
      workflowStatus: "in_progress",
      carriedOver: false,
      stageNames: ["Development"],
    },
    {
      id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      projectId: "44444444-4444-4444-8444-444444444444",
      type: "current",
      text: "Do not carry this one",
      tag: "support",
      workflowStatus: "done",
      carriedOver: false,
      stageNames: ["Development"],
    },
  ],
  risks: [],
  decisions: [
    {
      id: "99999999-9999-4999-8999-999999999999",
      text: "Unresolved decision",
      owner: "Department Head",
      deadline: null,
      impact: "Needs follow-up",
      resolvedAt: null,
      // This decision's product parent is present in the target section.
      productId: "44444444-4444-4444-8444-444444444444",
      stageNames: ["Development"],
    },
    {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaab",
      text: "Resolved decision",
      owner: "Department Head",
      deadline: null,
      impact: "Already done",
      resolvedAt: new Date("2026-04-08T12:00:00.000Z"),
      stageNames: ["Development"],
    },
  ],
  activities: [],
  reviews: [],
};

function createRepository(
  section: ReportSectionReadModel,
  // activity-first-class: the target period's re-attached activities. Defaults
  // to the source's set (the common case); a test passes `[]` to model an
  // activity archived/detached between periods (decision 0.3).
  targetActivities: ReportSectionReadModel["activities"] = section.activities,
  // Which side holds no sections; defaults to neither so both sides carry the
  // source section. Empty-source and empty-target are the two failure modes.
  emptySide: "source" | "target" | "neither" = "neither",
  additionalTargetSections: ReportSectionReadModel[] = [],
): CarryOverRepository {
  const executions = new Map<string, CarryOverExecution>();
  let targetSection: ReportSectionReadModel = {
    ...section,
    reportSectionId: "22222222-2222-4222-8222-222222222223",
    reportId: targetReportId,
    status: "draft",
    submittedAt: null,
    items: [],
    decisions: [],
    activities: targetActivities,
  };
  let records: CarryOverRecord[] = [];

  return {
    findExecutionByDedupeKey(dedupeKey: string) {
      for (const execution of executions.values()) {
        if (execution.dedupeKey === dedupeKey) {
          return Promise.resolve(structuredClone(execution));
        }
      }
      return Promise.resolve(null);
    },
    findPreviousReportId() {
      return Promise.resolve(null);
    },
    getSourceSections() {
      return Promise.resolve(
        emptySide === "source" ? [] : [structuredClone(section)],
      );
    },
    getTargetSections() {
      return Promise.resolve(
        emptySide === "target"
          ? []
          : [
              structuredClone(targetSection),
              ...structuredClone(additionalTargetSections),
            ],
      );
    },
    getTargetReportState() {
      return Promise.resolve({
        status: "draft" as const,
        periodState: "open" as const,
        periodStatus: "open" as const,
        archived: false,
        autoPublished: false,
        autoArchived: false,
        publishedAt: null,
        publishedById: null,
        reopenedAt: null,
      });
    },
    saveCarryOver(
      execution: CarryOverExecution,
      nextRecords: CarryOverRecord[],
      nextSections: ReportSectionReadModel[],
    ) {
      executions.set(execution.id, structuredClone(execution));
      records = structuredClone(nextRecords);
      targetSection = structuredClone(expectDefined(nextSections[0]));
      return Promise.resolve({
        execution: structuredClone(execution),
        records: structuredClone(records),
        targetSection: structuredClone(targetSection),
      });
    },
  };
}

describe("CarryOverService", () => {
  it("ignores an unrelated submitted target section", async () => {
    const unrelatedSubmitted: ReportSectionReadModel = {
      ...sourceSection,
      reportSectionId: "bbbb0000-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      reportId: targetReportId,
      authorId: unrelatedAuthorId,
      authorName: "Lead Beta",
      status: "submitted" as const,
      submittedAt: new Date("2026-04-09T10:00:00.000Z"),
    };
    const repo = createRepository(sourceSection, undefined, "neither", [
      unrelatedSubmitted,
    ]);
    const saved = vi.spyOn(repo, "saveCarryOver");
    const result = await new CarryOverService(
      repo,
      createNullLogger(),
    ).executeCarryOver(sourceReportId, targetReportId);

    expect(result.records).toHaveLength(2);
    expect(saved).toHaveBeenCalledOnce();
    expect(saved.mock.calls[0]?.[2]).toHaveLength(1);
    expect(saved.mock.calls[0]?.[2][0]?.authorId).toBe(sourceSection.authorId);
  });

  it("carries only next-period items and unresolved decisions into the target section", async () => {
    const service = new CarryOverService(
      createRepository(sourceSection),
      createNullLogger(),
    );
    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    expect(result.targetSection.items).toHaveLength(1);
    expect(result.targetSection.items[0]?.text).toBe(
      "Move this into next period",
    );
    expect(result.targetSection.items[0]?.type).toBe("current");
    expect(result.targetSection.decisions).toHaveLength(1);
    expect(result.targetSection.decisions[0]?.text).toBe("Unresolved decision");
  });

  it("marks carry-over lineage and becomes a no-op on replay", async () => {
    const service = new CarryOverService(
      createRepository(sourceSection),
      createNullLogger(),
    );
    const first = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );
    const second = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    expect(first.records).toHaveLength(2);
    expect(second.execution.id).toBe(first.execution.id);
    expect(second.targetSection.items).toHaveLength(1);
  });

  it("deduplicates a retry of a current item's next-period commitment", async () => {
    const stableId = "a0000000-0000-4000-8000-0000000000ae";
    const sourceWithCommitment: ReportSectionReadModel = {
      ...sourceSection,
      items: [
        {
          id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          stableId,
          projectId: "44444444-4444-4444-8444-444444444444",
          type: "current",
          text: "Delivered API",
          nextStepText: "Validate API",
          tag: "feature",
          workflowStatus: "in_progress",
          carriedOver: true,
          stageNames: ["Development"],
        },
      ],
      decisions: [],
    };
    const service = new CarryOverService(
      createRepository(sourceWithCommitment),
      createNullLogger(),
    );

    const first = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );
    const retry = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    expect(first.targetSection.items).toMatchObject([
      {
        stableId,
        text: "Validate API",
        nextStepText: null,
        workflowStatus: "planned",
      },
    ]);
    expect(retry.execution.id).toBe(first.execution.id);
    expect(retry.records).toEqual([]);
    expect(retry.targetSection.items).toHaveLength(1);
  });

  it("rejects carry-over when source and target report are identical", async () => {
    const service = new CarryOverService(
      createRepository(sourceSection),
      createNullLogger(),
    );

    await expect(
      service.executeCarryOver(sourceReportId, sourceReportId),
    ).rejects.toBeInstanceOf(CarryOverDomainError);
  });

  // A lineage the target section already holds must NOT be carried again — the
  // (reportSectionId, stableId) uniqueness would otherwise skip the item insert
  // (orphaning its CarryOverRecord) or trip P2002 on the decision insert.
  it("skips carrying a lineage the target section already holds", async () => {
    const LINEAGE = "a0000000-0000-4000-8000-0000000000ab";
    const projectId = "44444444-4444-4444-8444-444444444444";
    const src: ReportSectionReadModel = {
      ...sourceSection,
      items: [
        {
          id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          stableId: LINEAGE,
          projectId,
          type: "next",
          text: "Same lineage as target",
          tag: "feature",
          workflowStatus: "in_progress",
          carriedOver: false,
          stageNames: ["Development"],
        },
      ],
      decisions: [],
    };
    // The target already contains the same lineage (e.g. an earlier carry).
    const target: ReportSectionReadModel = {
      ...src,
      reportSectionId: "22222222-2222-4222-8222-222222222223",
      reportId: targetReportId,
      status: "draft",
      submittedAt: null,
      items: [
        {
          id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
          stableId: LINEAGE,
          projectId,
          type: "current",
          text: "Same lineage as target",
          tag: "feature",
          workflowStatus: "in_progress",
          carriedOver: true,
          stageNames: ["Development"],
        },
      ],
    };
    const repo: CarryOverRepository = {
      findExecutionByDedupeKey: () => Promise.resolve(null),
      findPreviousReportId: () => Promise.resolve(null),
      getSourceSections: () => Promise.resolve([structuredClone(src)]),
      getTargetSections: () => Promise.resolve([structuredClone(target)]),
      getTargetReportState: () =>
        Promise.resolve({
          status: "draft" as const,
          periodState: "open" as const,
          periodStatus: "open" as const,
          archived: false,
          autoPublished: false,
          autoArchived: false,
          publishedAt: null,
          publishedById: null,
          reopenedAt: null,
        }),
      saveCarryOver: (execution, records, sections) =>
        Promise.resolve({
          execution,
          records,
          targetSection: expectDefined(sections[0]),
        }),
    };
    const service = new CarryOverService(repo, createNullLogger());
    const result = await service.executeCarryOver(
      sourceReportId,
      targetReportId,
    );

    // The lineage is already present → not carried again: no records, no count.
    expect(result.execution.carriedItemCount).toBe(0);
    expect(result.records).toHaveLength(0);
    // And the target still holds exactly one row for that lineage (no duplicate).
    expect(
      result.targetSection.items.filter((i) => i.stableId === LINEAGE),
    ).toHaveLength(1);
  });
});
