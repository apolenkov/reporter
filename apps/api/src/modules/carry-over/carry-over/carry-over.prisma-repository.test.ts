import type { CarryOverExecution } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { publishedSnapshotFixture } from "../../../test-utils/prisma-test-helper/prisma-test-helper.js";
import { baseRow } from "../../report-sections/test-seams/index.js";
import { CarryOverConflictError } from "../carry-over-2/carry-over.service";
import { CarryOverPrismaRepository } from "./carry-over.prisma-repository";

const sourceReportId = "22222222-2222-4222-8222-222222222222";
const targetReportId = "55555555-5555-4555-8555-555555555555";

const execution: CarryOverExecution = {
  id: "aaaa0000-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  sourceReportId,
  targetReportId,
  dedupeKey: `${sourceReportId}:${targetReportId}`,
  status: "completed",
  startedAt: new Date("2026-05-04T09:30:00.000Z"),
  completedAt: new Date("2026-05-04T09:30:00.000Z"),
  carriedItemCount: 1,
  carriedDecisionCount: 0,
};

function carriedItem(id: string, reportSectionId: string, createdAt: Date) {
  return {
    id,
    stableId: "12120000-1212-4212-8212-121212121212",
    reportSectionId,
    projectId: "44444444-4444-4444-8444-444444444444",
    activityId: null,
    type: "current" as const,
    text: "Beta carried item",
    tag: "feature" as const,
    workflowStatus: "in_progress" as const,
    carriedOver: true,
    priorityRank: null,
    pausedReason: null,
    nextStepText: null,
    resolution: null,
    stageNames: ["Development"],
    createdAt,
    updatedAt: createdAt,
    project: { name: "Product" },
    recordComments: [],
  };
}

// The pg-adapter P2002 shape (meta.target unset, identity in message + meta).
function pgAdapterP2002(originalMessage: string, message: string): unknown {
  return {
    code: "P2002",
    message,
    meta: {
      driverAdapterError: { cause: { originalMessage } },
    },
  };
}

// The P2002 catch must classify the violated constraint: only the dedupeKey
// index is a concurrent-carry race; any other P2002 is a real write failure
// and must re-throw, never resolve to a winner.
describe("CarryOverPrismaRepository.saveCarryOver — P2002 classification", () => {
  it("re-throws a P2002 that is not the dedupeKey race instead of resolving it", async () => {
    const unrelatedP2002 = pgAdapterP2002(
      'duplicate key value violates unique constraint "CarryOverRecord_pkey"',
      "Unique constraint failed on the fields: (`id`)",
    );
    const prisma = {
      $transaction: vi.fn().mockRejectedValue(unrelatedP2002),
      carryOverExecution: { findUnique: vi.fn().mockResolvedValue(null) },
    };
    const repo = new CarryOverPrismaRepository(prisma as never);

    await expect(repo.saveCarryOver(execution, [], [])).rejects.toBe(unrelatedP2002);
    // A misclassified race would have read back a winner; the original error
    // must surface untouched.
    expect(prisma.carryOverExecution.findUnique).not.toHaveBeenCalled();
  });

  it("still resolves a genuine dedupeKey P2002 to the winner's execution", async () => {
    const dedupeP2002 = pgAdapterP2002(
      'duplicate key value violates unique constraint "CarryOverExecution_dedupeKey_key"',
      "Unique constraint failed on the fields: (`dedupeKey`)",
    );
    const winnerRow = {
      id: "bbbb0000-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      sourceReportId,
      targetReportId,
      dedupeKey: execution.dedupeKey,
      status: "completed",
      createdAt: new Date("2026-05-04T09:30:00.000Z"),
      updatedAt: new Date("2026-05-04T09:30:00.000Z"),
      records: [],
    };
    const prisma = {
      $transaction: vi.fn().mockRejectedValue(dedupeP2002),
      carryOverExecution: {
        findUnique: vi.fn().mockResolvedValue(winnerRow),
      },
      reportSection: {
        findMany: vi.fn().mockResolvedValue([
          baseRow({
            id: "cccc0000-cccc-4ccc-8ccc-cccccccccccc",
            reportId: targetReportId,
          }),
        ]),
      },
    };
    const repo = new CarryOverPrismaRepository(prisma as never);

    // The loser resolves to the winner's recorded execution: the dedupeKey
    // classification matches, so resolution reads back the winner by key.
    const result = await repo.saveCarryOver(execution, [], []);
    expect(result).toMatchObject({
      execution: {
        id: winnerRow.id,
        dedupeKey: execution.dedupeKey,
        carriedItemCount: 0,
        carriedDecisionCount: 0,
      },
      records: [],
      targetSection: {
        reportSectionId: "cccc0000-cccc-4ccc-8ccc-cccccccccccc",
        reportId: targetReportId,
      },
    });
    expect(prisma.carryOverExecution.findUnique).toHaveBeenCalledWith({
      where: { dedupeKey: execution.dedupeKey },
      include: { records: true },
    });
    // The integration fixture deliberately swaps the winner's report IDs.
    // A section from the losing report must never narrow its lookup.
    const foreignSection = {
      ...result.targetSection,
      reportSectionId: "dddd0000-dddd-4ddd-8ddd-dddddddddddd",
      reportId: sourceReportId,
    };
    await repo.saveCarryOver(execution, [], [foreignSection]);
    const query: { where: unknown } = prisma.reportSection.findMany.mock.lastCall?.[0] as {
      where: unknown;
    };
    expect(query.where).toEqual({
      reportId: targetReportId,
    });
  });

  it.each(["draft", "submitted"] as const)(
    "resolves an untraceable P2002 winner only for an all-draft report (%s)",
    async (status) => {
      const createdAt = new Date("2026-05-04T09:30:00.000Z");
      const id = "bbbb0000-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
      const draft = baseRow({
        id: "cccc0000-cccc-4ccc-8ccc-cccccccccccc",
        reportId: targetReportId,
        status: "draft",
      });
      const sections =
        status === "submitted" ? [draft, baseRow({ reportId: targetReportId, status })] : [draft];
      const prisma = {
        $transaction: vi
          .fn()
          .mockRejectedValue(
            pgAdapterP2002(
              'duplicate key value violates unique constraint "CarryOverExecution_dedupeKey_key"',
              "Unique constraint failed on the fields: (`dedupeKey`)",
            ),
          ),
        carryOverExecution: {
          findUnique: vi.fn().mockResolvedValue({
            id,
            sourceReportId,
            targetReportId,
            dedupeKey: execution.dedupeKey,
            status: "completed",
            createdAt,
            updatedAt: createdAt,
            records: [
              {
                id: "eeee0000-eeee-4eee-8eee-eeeeeeeeeeee",
                executionId: id,
                sourceItemId: "ffff0000-ffff-4fff-8fff-ffffffffffff",
                sourceDecisionId: null,
                targetItemId: "dddd0000-dddd-4ddd-8ddd-dddddddddddd",
                targetDecisionId: null,
                recordType: "item",
                createdAt,
              },
            ],
          }),
        },
        reportSection: {
          // The winning item has since been deleted. No row matches the narrow OR filter.
          findMany: vi.fn(({ where }: { where: { reportId: string; OR?: unknown } }) =>
            Promise.resolve(where.reportId === targetReportId && !where.OR ? sections : []),
          ),
          count: vi.fn().mockResolvedValue(status === "submitted" ? 1 : 0),
        },
      };
      const repo = new CarryOverPrismaRepository(prisma as never);
      const result = repo.saveCarryOver(execution, [], []);
      if (status === "submitted") {
        await expect(result).rejects.toBeInstanceOf(CarryOverConflictError);
      } else {
        await expect(result).resolves.toMatchObject({
          execution: { id },
          targetSection: { reportSectionId: draft.id },
        });
      }
    },
  );

  it("rejects a dedupeKey P2002 race when a winner record belongs to a submitted section", async () => {
    const dedupeP2002 = pgAdapterP2002(
      'duplicate key value violates unique constraint "CarryOverExecution_dedupeKey_key"',
      "Unique constraint failed on the fields: (`dedupeKey`)",
    );
    const createdAt = new Date("2026-05-04T09:30:00.000Z");
    const alphaTargetItemId = "dddd0000-dddd-4ddd-8ddd-dddddddddddd";
    const winnerRow = {
      id: "bbbb0000-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      sourceReportId,
      targetReportId,
      dedupeKey: execution.dedupeKey,
      status: "completed",
      createdAt,
      updatedAt: createdAt,
      records: [
        {
          id: "eeee0000-eeee-4eee-8eee-eeeeeeeeeeee",
          executionId: "bbbb0000-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          sourceItemId: "ffff0000-ffff-4fff-8fff-ffffffffffff",
          sourceDecisionId: null,
          targetItemId: alphaTargetItemId,
          targetDecisionId: null,
          recordType: "item",
          createdAt,
        },
      ],
    };
    const prisma = {
      $transaction: vi.fn().mockRejectedValue(dedupeP2002),
      carryOverExecution: {
        findUnique: vi.fn().mockResolvedValue(winnerRow),
      },
      reportSection: {
        findMany: vi.fn().mockResolvedValue([
          baseRow({
            id: "11110000-1111-4111-8111-111111111111",
            reportId: targetReportId,
            status: "submitted",
            items: [
              carriedItem(alphaTargetItemId, "11110000-1111-4111-8111-111111111111", createdAt),
            ],
          }),
          baseRow({
            id: "cccc0000-cccc-4ccc-8ccc-cccccccccccc",
            reportId: targetReportId,
            status: "draft",
          }),
        ]),
      },
    };
    const repo = new CarryOverPrismaRepository(prisma as never);

    await expect(repo.saveCarryOver(execution, [], [])).rejects.toBeInstanceOf(
      CarryOverConflictError,
    );
  });

  it("resolves a dedupeKey P2002 race when submitted Alpha is untouched and winner records live in draft Beta", async () => {
    const dedupeP2002 = pgAdapterP2002(
      'duplicate key value violates unique constraint "CarryOverExecution_dedupeKey_key"',
      "Unique constraint failed on the fields: (`dedupeKey`)",
    );
    const createdAt = new Date("2026-05-04T09:30:00.000Z");
    const betaSectionId = "cccc0000-cccc-4ccc-8ccc-cccccccccccc";
    const betaTargetItemId = "dddd0000-dddd-4ddd-8ddd-dddddddddddd";
    const winnerRow = {
      id: "bbbb0000-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      sourceReportId,
      targetReportId,
      dedupeKey: execution.dedupeKey,
      status: "completed",
      createdAt,
      updatedAt: createdAt,
      records: [
        {
          id: "eeee0000-eeee-4eee-8eee-eeeeeeeeeeee",
          executionId: "bbbb0000-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          sourceItemId: "ffff0000-ffff-4fff-8fff-ffffffffffff",
          sourceDecisionId: null,
          targetItemId: betaTargetItemId,
          targetDecisionId: null,
          recordType: "item",
          createdAt,
        },
      ],
    };
    const prisma = {
      $transaction: vi.fn().mockRejectedValue(dedupeP2002),
      carryOverExecution: {
        findUnique: vi.fn().mockResolvedValue(winnerRow),
      },
      reportSection: {
        findMany: vi.fn().mockResolvedValue([
          baseRow({
            id: "11110000-1111-4111-8111-111111111111",
            reportId: targetReportId,
            status: "submitted",
          }),
          baseRow({
            id: "88880000-8888-4888-8888-888888888888",
            reportId: targetReportId,
            status: "draft",
          }),
          baseRow({
            id: betaSectionId,
            reportId: targetReportId,
            status: "draft",
            items: [carriedItem(betaTargetItemId, betaSectionId, createdAt)],
          }),
        ]),
      },
    };
    const repo = new CarryOverPrismaRepository(prisma as never);

    await expect(repo.saveCarryOver(execution, [], [])).resolves.toMatchObject({
      execution: { id: winnerRow.id },
      records: [{ id: "eeee0000-eeee-4eee-8eee-eeeeeeeeeeee" }],
      targetSection: { reportSectionId: betaSectionId, status: "draft" },
    });
  });
});

describe("CarryOverPrismaRepository.getSourceSections", () => {
  it("uses the published snapshot after live source rows are removed", async () => {
    const liveFindMany = vi
      .fn()
      .mockRejectedValue(new Error("published source must not read live sections"));
    const prisma = {
      report: {
        findUnique: vi.fn().mockResolvedValue({
          periodStatus: "published",
          publishedSnapshot: publishedSnapshotFixture({
            reportId: sourceReportId,
            periodStart: "2026-04-27",
            periodEnd: "2026-05-01",
            publishedAt: "2026-05-04T09:30:00.000Z",
            sectionOwners: [
              {
                reportSectionId: "33333333-3333-4333-8333-333333333333",
                authorId: "44444444-4444-4444-8444-444444444444",
                authorName: "Published Lead",
                groupId: "66666666-6666-4666-8666-666666666666",
                groupName: "Published Group",
              },
            ],
          }),
        }),
      },
      reportSection: { findMany: liveFindMany },
    };
    const repo = new CarryOverPrismaRepository(prisma as never);

    const sections = await repo.getSourceSections(sourceReportId);

    expect(sections).toHaveLength(1);
    expect(sections[0]?.authorName).toBe("Published Lead");
    expect(liveFindMany).not.toHaveBeenCalled();
  });
});

describe("CarryOverPrismaRepository.findExecutionWithRecordsByDedupeKey", () => {
  it("returns both execution and records from the single include-records query", async () => {
    const sourceItemId = "77777777-7777-4777-8777-777777777777";
    const targetItemId = "88888888-8888-4888-8888-888888888888";
    const createdAt = new Date("2026-05-04T09:30:00.000Z");
    const prisma = {
      carryOverExecution: {
        findUnique: vi.fn().mockResolvedValue({
          id: execution.id,
          sourceReportId,
          targetReportId,
          dedupeKey: execution.dedupeKey,
          status: "completed",
          createdAt,
          updatedAt: createdAt,
          records: [
            {
              id: "99999999-9999-4999-8999-999999999999",
              executionId: execution.id,
              sourceItemId,
              sourceDecisionId: null,
              targetItemId,
              targetDecisionId: null,
              recordType: "item",
              createdAt,
            },
          ],
        }),
      },
    };
    const repo = new CarryOverPrismaRepository(prisma as never);

    const found = await repo.findExecutionWithRecordsByDedupeKey(execution.dedupeKey);

    expect(prisma.carryOverExecution.findUnique).toHaveBeenCalledExactlyOnceWith({
      where: { dedupeKey: execution.dedupeKey },
      include: { records: true },
    });
    expect(found).toMatchObject({
      execution: {
        id: execution.id,
        dedupeKey: execution.dedupeKey,
        carriedItemCount: 1,
        carriedDecisionCount: 0,
      },
      records: [
        {
          sourceItemId,
          targetItemId,
          sourceDecisionId: null,
          targetDecisionId: null,
        },
      ],
    });
  });

  it("returns null when no execution exists for the dedupe key", async () => {
    const prisma = {
      carryOverExecution: {
        findUnique: vi.fn().mockResolvedValue(null),
      },
    };
    const repo = new CarryOverPrismaRepository(prisma as never);

    await expect(repo.findExecutionWithRecordsByDedupeKey(execution.dedupeKey)).resolves.toBeNull();
  });
});
