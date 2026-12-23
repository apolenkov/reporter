import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  seedTestData,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper";
import { buildTransition } from "../../period/index.js";
import { LeadFormConstraintError } from "../domain/lead-form-shared";
import { resolvePlanTx } from "./item-outcome/item-outcome.transaction";
import {
  assignOutcomeStage,
  createOutcomePeriod,
  outcomeCommand,
  publishReportFixture,
  seedOutcomeItem,
  seedPriorPlan,
} from "./item-outcome-source-freshness/item-outcome.integration.fixtures.js";

const STALE_SOURCE_MESSAGE = "This plan has a newer historical occurrence. Reload the report.";

describe("item outcome source freshness (real database)", () => {
  const prisma = createTestPrisma();
  const prismaService = prisma as unknown as PrismaService;
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
    await assignOutcomeStage(prisma, testData);
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  async function seedNewerTerminal(stableId: string, sourceKind: "submitted" | "published") {
    const item = await seedOutcomeItem(prisma, {
      sectionId: testData.section.id,
      projectId: testData.project.id,
      stableId,
      type: "current",
      workflowStatus: "done",
      text: "Latest terminal result",
    });
    if (sourceKind === "published") {
      await publishReportFixture(prisma, {
        reportId: testData.report.id,
        sectionId: testData.section.id,
        authorId: testData.lead.id,
        groupId: expectDefined(testData.lead.reportingGroupId),
      });
    } else {
      await prisma.reportSection.update({
        where: { id: testData.section.id },
        data: {
          status: "submitted",
          submittedAt: new Date("2026-04-13T18:00:00.000Z"),
        },
      });
    }
    return item;
  }

  it.each(["submitted", "published"] as const)(
    "rejects an older source shadowed by a newer %s terminal without residue",
    async (newerKind) => {
      const older = await seedPriorPlan(prisma, testData);
      await seedNewerTerminal(older.item.stableId, newerKind);
      const target = await createOutcomePeriod(prisma, testData, 1);
      const input = outcomeCommand(
        target.section.id,
        {
          kind: "prior",
          reportId: older.report.id,
          recordId: older.item.id,
        },
        { outcome: "done" },
      );

      const failure = resolvePlanTx(prismaService, input, testData.lead.id);
      await expect(failure).rejects.toBeInstanceOf(LeadFormConstraintError);
      await expect(failure).rejects.toThrow(STALE_SOURCE_MESSAGE);

      await expect(
        prisma.reportSection.findUniqueOrThrow({
          where: { id: target.section.id },
          select: { version: true },
        }),
      ).resolves.toEqual({ version: 1 });
      await expect(
        prisma.item.count({ where: { reportSectionId: target.section.id } }),
      ).resolves.toBe(0);
      await expect(
        prisma.itemOutcomeEvent.count({
          where: { reportSectionId: target.section.id },
        }),
      ).resolves.toBe(0);
    },
  );

  it("allows Plan next from the latest terminal occurrence and preserves both prior snapshots", async () => {
    const older = await seedPriorPlan(prisma, testData);
    const latest = await seedNewerTerminal(older.item.stableId, "published");
    const latestSnapshot = expectDefined(
      (
        await prisma.report.findUniqueOrThrow({
          where: { id: testData.report.id },
          select: { publishedSnapshot: true },
        })
      ).publishedSnapshot,
    );
    const target = await createOutcomePeriod(prisma, testData, 1);

    const result = await resolvePlanTx(
      prismaService,
      outcomeCommand(
        target.section.id,
        {
          kind: "prior",
          reportId: testData.report.id,
          recordId: latest.id,
        },
        { outcome: "plan_next" },
      ),
      testData.lead.id,
    );

    expect(result).toMatchObject({
      stableId: older.item.stableId,
      replayed: false,
      section: {
        version: 2,
        items: [
          {
            stableId: older.item.stableId,
            type: "next",
            workflowStatus: "planned",
          },
        ],
      },
    });
    await expect(
      prisma.itemOutcomeEvent.count({
        where: { reportSectionId: target.section.id },
      }),
    ).resolves.toBe(1);
    await expect(
      prisma.report.findMany({
        where: { id: { in: [older.report.id, testData.report.id] } },
        orderBy: { periodStart: "asc" },
        select: { publishedSnapshot: true },
      }),
    ).resolves.toEqual([
      { publishedSnapshot: older.snapshot },
      { publishedSnapshot: latestSnapshot },
    ]);
  });

  it("does not let a foreign author with the same stableId shadow the source", async () => {
    const older = await seedPriorPlan(prisma, testData);
    const foreignAuthor = await prisma.user.create({
      data: {
        email: "foreign-lead@test.local",
        name: "Foreign Lead",
        lastName: "Foreign",
        firstName: "Lead",
        role: "lead",
        samlId: "foreign-lead-test",
        reportingGroupId: expectDefined(testData.lead.reportingGroupId),
      },
    });
    const foreignSection = await prisma.reportSection.create({
      data: {
        reportId: testData.report.id,
        authorId: foreignAuthor.id,
        status: "submitted",
        submittedAt: new Date("2026-04-13T18:00:00.000Z"),
      },
    });
    await seedOutcomeItem(prisma, {
      sectionId: foreignSection.id,
      projectId: testData.project.id,
      stableId: older.item.stableId,
      type: "current",
      workflowStatus: "done",
      text: "Foreign newer result",
    });

    const target = await createOutcomePeriod(prisma, testData, 1);
    const result = await resolvePlanTx(
      prismaService,
      outcomeCommand(
        target.section.id,
        {
          kind: "prior",
          reportId: older.report.id,
          recordId: older.item.id,
        },
        { outcome: "done" },
      ),
      testData.lead.id,
    );

    expect(result).toMatchObject({
      replayed: false,
      stableId: older.item.stableId,
      section: {
        version: 2,
        items: [
          {
            stableId: older.item.stableId,
            text: "Published prior promise",
            type: "current",
            workflowStatus: "done",
          },
        ],
      },
    });
  });

  it("uses the frozen snapshot when a prior report has been reopened", async () => {
    const older = await seedPriorPlan(prisma, testData);
    const reopenedAt = new Date("2027-01-01T18:00:00.000Z");
    await prisma.report.update({
      where: { id: older.report.id },
      data: buildTransition("reopen", { now: reopenedAt }),
    });

    await expect(
      prisma.report.findUniqueOrThrow({
        where: { id: older.report.id },
        select: {
          status: true,
          periodState: true,
          periodStatus: true,
          publishedSnapshot: true,
        },
      }),
    ).resolves.toEqual({
      status: "published",
      periodState: "open",
      periodStatus: "reopened",
      publishedSnapshot: older.snapshot,
    });

    const target = await createOutcomePeriod(prisma, testData, 1);
    const result = await resolvePlanTx(
      prismaService,
      outcomeCommand(
        target.section.id,
        {
          kind: "prior",
          reportId: older.report.id,
          recordId: older.item.id,
        },
        { outcome: "done" },
      ),
      testData.lead.id,
    );

    expect(result).toMatchObject({
      replayed: false,
      stableId: older.item.stableId,
      section: {
        version: 2,
        items: [
          {
            stableId: older.item.stableId,
            text: "Published prior promise",
            type: "current",
            workflowStatus: "done",
          },
        ],
      },
    });
    await expect(
      prisma.item.findUniqueOrThrow({
        where: { id: older.item.id },
        select: { text: true, workflowStatus: true },
      }),
    ).resolves.toEqual({
      text: "Drifted live row",
      workflowStatus: "postponed",
    });
  });

  it("does not let an intermediate draft duplicate shadow the source", async () => {
    const older = await seedPriorPlan(prisma, testData);
    await seedOutcomeItem(prisma, {
      sectionId: testData.section.id,
      projectId: testData.project.id,
      stableId: older.item.stableId,
      type: "current",
      workflowStatus: "done",
      text: "Intermediate draft duplicate",
    });

    const target = await createOutcomePeriod(prisma, testData, 1);
    const result = await resolvePlanTx(
      prismaService,
      outcomeCommand(
        target.section.id,
        {
          kind: "prior",
          reportId: older.report.id,
          recordId: older.item.id,
        },
        { outcome: "done" },
      ),
      testData.lead.id,
    );

    expect(result).toMatchObject({
      replayed: false,
      stableId: older.item.stableId,
      section: {
        version: 2,
        items: [
          {
            stableId: older.item.stableId,
            text: "Published prior promise",
            type: "current",
            workflowStatus: "done",
          },
        ],
      },
    });
    await expect(
      prisma.reportSection.findUniqueOrThrow({
        where: { id: testData.section.id },
        select: { status: true, version: true },
      }),
    ).resolves.toEqual({ status: "draft", version: 1 });
    await expect(
      prisma.item.findUniqueOrThrow({
        where: {
          reportSectionId_stableId: {
            reportSectionId: testData.section.id,
            stableId: older.item.stableId,
          },
        },
        select: { text: true, workflowStatus: true },
      }),
    ).resolves.toEqual({
      text: "Intermediate draft duplicate",
      workflowStatus: "done",
    });
  });
});
