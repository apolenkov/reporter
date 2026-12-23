import { Prisma } from "@prisma/client";
import {
  buildPublishedProjections,
  composeName,
  publishedReportSnapshotSchema,
} from "@weeklyreport/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

type RaceOperation = "publish" | "archive" | "reopen";

function expectedRestoredReport(
  operation: RaceOperation,
): Readonly<Record<string, string | boolean>> {
  if (operation === "publish") {
    return {
      status: "published",
      periodState: "published",
      periodStatus: "published",
      archived: false,
    };
  }
  if (operation === "archive") return { periodState: "archived", archived: true };
  return {
    status: "published",
    periodState: "open",
    periodStatus: "reopened",
    archived: false,
  };
}

import { expectDefined } from "../../../test-utils/expect-defined.js";
import { createPauseGate } from "../../../test-utils/paused-prisma.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  publishedSnapshotFixture,
  seedTestData,
  TEST_IDS,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper";
import { PeriodPrismaRepository } from "../../period/infrastructure/period/period.prisma-repository.js";
import { lockAllReminderPolicies } from "../../reminders/index.js";
import { WeeklyReportPrismaRepository } from "../../weekly-report/weekly-report/weekly-report.prisma-repository.js";
import { archivePeriod } from "../admin-jobs/admin-period-lifecycle";
import { lockRestoredReports } from "../admin-snapshot/period-locks.js";
import { lockReminderRestoreGraph } from "../admin-snapshot/reminder-locks.js";
import { AdminPrismaRepository } from "./admin.prisma-repository";

describe("AdminPrismaRepository (integration)", () => {
  const prisma = createTestPrisma();
  const repo = new AdminPrismaRepository(prisma as never);
  // Re-seeded per test after cleanDatabase, so the binding has to be mutable.
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
  });

  type PublishedSnapshotOverrides = Pick<
    Parameters<typeof publishedSnapshotFixture>[0],
    "publishedAt"
  > &
    Partial<
      Omit<
        Parameters<typeof publishedSnapshotFixture>[0],
        "reportId" | "periodStart" | "periodEnd" | "publishedAt"
      >
    >;
  const publishedSnapshot = (overrides: PublishedSnapshotOverrides) =>
    publishedSnapshotFixture({
      reportId: testData.report.id,
      periodStart: testData.report.periodStart,
      periodEnd: testData.report.periodEnd,
      ...overrides,
    });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  type LifecycleReport = Awaited<ReturnType<PeriodPrismaRepository["getReportById"]>>;

  const publishedReportData = (publishedAt: Date, snapshot: Prisma.InputJsonValue) =>
    ({
      status: "published",
      periodStatus: "published",
      periodState: "published",
      archived: false,
      publishedAt,
      publishedById: testData.head.id,
      publishedSnapshot: snapshot,
    }) as const;

  const reopenedDraftData = () =>
    ({
      status: "draft",
      periodStatus: "open",
      periodState: "open",
      archived: false,
      publishedAt: null,
      publishedById: null,
      publishedSnapshot: Prisma.JsonNull,
    }) as const;

  async function seedPublishedReport(publishedAt: Date, snapshot: Prisma.InputJsonValue) {
    await prisma.report.update({
      where: { id: testData.report.id },
      data: publishedReportData(publishedAt, snapshot),
    });
    const projections = buildPublishedProjections(publishedReportSnapshotSchema.parse(snapshot));
    await prisma.publishedSectionScope.createMany({
      data: [...projections.sectionScopes],
    });
    await prisma.publishedSearchDocument.createMany({
      data: [...projections.searchDocuments],
    });
  }

  function startCompetingTransition(
    operation: RaceOperation,
    periodRepository: PeriodPrismaRepository,
    lifecycleExpected: LifecycleReport,
  ): Promise<unknown> {
    const reportId = testData.report.id;
    if (operation === "archive") return archivePeriod(prisma as never, reportId);
    if (!lifecycleExpected) {
      throw new Error(`fixture report ${reportId} was not found`);
    }
    return operation === "publish"
      ? periodRepository.publishPeriod(reportId, testData.head.id, lifecycleExpected)
      : periodRepository.reopenPeriod(reportId, lifecycleExpected, {
          enforceSingleReopen: false,
        });
  }

  const projectionsOf = (publishedSnapshotJson: unknown) =>
    publishedSnapshotJson
      ? buildPublishedProjections(publishedReportSnapshotSchema.parse(publishedSnapshotJson))
      : { sectionScopes: [], searchDocuments: [] };

  it.each([
    ["publish", "draft"],
    ["archive", "published"],
    ["reopen", "published"],
  ] as const)(
    "serializes snapshot restore before %s without losing lifecycle or projections",
    async (operation, initialState) => {
      const reportId = testData.report.id;
      const publishedAt = new Date("2026-08-10T15:00:00.000Z");
      const snapshot = publishedSnapshot({
        publishedAt,
        publishedById: testData.head.id,
      });
      if (initialState === "published") await seedPublishedReport(publishedAt, snapshot);

      const periodRepository = new PeriodPrismaRepository(
        prisma as never,
        new WeeklyReportPrismaRepository(prisma as never),
      );
      // Publishing requires a submitted section; the shared fixture seeds a draft.
      await prisma.reportSection.update({
        where: { id: testData.section.id },
        data: { status: "submitted" },
      });
      const lifecycleExpected =
        operation === "archive" ? null : await periodRepository.getReportById(reportId);
      if (operation !== "archive" && !lifecycleExpected) {
        throw new Error(`fixture report ${reportId} was not found`);
      }

      const restoreGate = createPauseGate();
      const restore = prisma.$transaction(async (tx) => {
        await lockAllReminderPolicies(tx);
        await lockReminderRestoreGraph(tx, {
          ruleIds: [],
          targetPolicyIds: [],
          reportIds: [reportId],
        });
        await restoreGate.pause();
        await tx.$queryRaw`
          SELECT "id" FROM "Report" WHERE "id" = ${reportId} FOR UPDATE
        `;
        await tx.report.update({
          where: { id: reportId },
          data:
            initialState === "published"
              ? publishedReportData(publishedAt, snapshot)
              : reopenedDraftData(),
        });
      });
      await restoreGate.paused;

      const competing = startCompetingTransition(operation, periodRepository, lifecycleExpected);
      restoreGate.release();
      await expect(restore).resolves.toBeUndefined();
      await competing;

      const finalReport = await prisma.report.findUnique({
        where: { id: reportId },
        select: {
          status: true,
          periodState: true,
          periodStatus: true,
          archived: true,
          publishedSnapshot: true,
        },
      });
      expect(finalReport).not.toBeNull();
      expect(finalReport).toMatchObject(expectedRestoredReport(operation));
      const expected = projectionsOf(finalReport?.publishedSnapshot);
      await expect(prisma.publishedSectionScope.findMany({ where: { reportId } })).resolves.toEqual(
        expected.sectionScopes,
      );
      await expect(
        prisma.publishedSearchDocument.findMany({ where: { reportId } }),
      ).resolves.toEqual(expected.searchDocuments);
    },
  );

  it("acquires multiple restored Report locks in one deterministic order", async () => {
    const second = await prisma.report.create({
      data: {
        periodStart: new Date("2026-08-17T00:00:00.000Z"),
        periodEnd: new Date("2026-08-23T23:59:59.999Z"),
      },
    });
    await expect(
      Promise.all([
        prisma.$transaction((tx) => lockRestoredReports(tx, [second.id, testData.report.id])),
        prisma.$transaction((tx) => lockRestoredReports(tx, [testData.report.id, second.id])),
      ]),
    ).resolves.toHaveLength(2);
  });

  it("lets the manual precheck and writer reuse a historical date range", async () => {
    await prisma.report.update({
      where: { id: testData.report.id },
      data: {
        status: "published",
        periodStatus: "published",
        periodState: "published",
        publishedAt: new Date("2026-04-12T10:00:00.000Z"),
        publishedSnapshot: publishedSnapshot({
          publishedAt: new Date("2026-04-12T10:00:00.000Z"),
        }),
      },
    });

    await expect(
      repo.findOverlappingPeriod({
        periodStart: testData.report.periodStart,
        periodEnd: testData.report.periodEnd,
      }),
    ).resolves.toBeNull();
    await expect(
      repo.createPeriodManual({
        periodStart: testData.report.periodStart,
        periodEnd: testData.report.periodEnd,
        deadline: new Date("2026-04-10T15:00:00.000Z"),
        weekLabel: "Historical range reuse",
        periodState: "open",
      }),
    ).resolves.toMatchObject({ periodState: "open" });
  });

  it("getSnapshot returns users, projects, periods, and rules", async () => {
    const policyId = "a0000000-0000-4000-a000-000000000601";
    await prisma.reminderPolicy.create({
      data: {
        id: policyId,
        kind: "deadline",
        offsetMinutes: -1440,
        timezone: "Europe/Moscow",
        audience: "LEAD_WITH_DRAFT",
        active: true,
        validFrom: new Date("2026-01-01T00:00:00.000Z"),
      },
    });
    await prisma.reminderRule.create({
      data: {
        id: TEST_IDS.reminderRule,
        policyId,
        kind: "deadline",
        fireAt: new Date("2026-04-10T00:00:00.000Z"),
        deadline: expectDefined(testData.report.deadline),
        timezone: "Europe/Moscow",
        status: "active",
        version: 1,
        reportId: testData.report.id,
      },
    });

    const snapshot = await repo.getSnapshot();

    expect(snapshot.users.length).toBeGreaterThanOrEqual(2); // head + lead
    expect(snapshot.projects.length).toBeGreaterThanOrEqual(1);
    expect(snapshot.periods.length).toBeGreaterThanOrEqual(1);
    expect(snapshot.reminderRules.length).toBeGreaterThanOrEqual(1);

    const leadUser = snapshot.users.find((u) => u.email === "lead1@test.local");
    expect(leadUser).toBeDefined();
    expect(expectDefined(leadUser).name).toBe("Test Lead 1");
    expect(expectDefined(leadUser).role).toBe("lead");

    const proj = snapshot.projects.find((p) => p.name === "Test Project 1");
    expect(proj).toBeDefined();
    expect(expectDefined(proj).leadId).toBe(testData.lead.id);
    expect(expectDefined(proj).leadName).toBe("Test Lead 1");

    const period = snapshot.periods.find((p) => p.id === testData.report.id);
    expect(period).toBeDefined();
    expect(expectDefined(period).status).toBe("draft");
  });

  it("round-trips an admin week label through fresh period restore", async () => {
    const weekLabel = "Apr 7–13 recovery";
    await prisma.report.update({
      where: { id: testData.report.id },
      data: { weekLabel },
    });
    const snapshot = await repo.getSnapshot();
    await prisma.report.delete({ where: { id: testData.report.id } });

    await repo.saveSnapshot(snapshot);

    expect(
      await prisma.report.findUniqueOrThrow({
        where: { id: testData.report.id },
      }),
    ).toMatchObject({ weekLabel });
  });

  it("saveSnapshot updates entities correctly", async () => {
    const snapshot = await repo.getSnapshot();

    // The denormalized `name` is recomputed server-side from the structured
    // parts, so setting it directly no longer persists — edit the parts.
    const updatedUsers = snapshot.users.map((u) =>
      u.id === testData.lead.id
        ? {
            ...u,
            lastName: "Updated",
            firstName: "Lead",
            middleName: "Name",
            isActive: false,
          }
        : u,
    );

    const updatedProjects = [
      ...snapshot.projects,
      {
        id: TEST_IDS.newProject,
        name: "New Admin Project",
        archived: false,
        leadId: testData.lead.id,
        leadName: "Updated Lead Name",
      },
    ];

    const updatedSnapshot = {
      ...snapshot,
      users: updatedUsers,
      projects: updatedProjects,
    };

    const saved = await repo.saveSnapshot(updatedSnapshot);

    const savedLead = saved.users.find((u) => u.id === testData.lead.id);
    expect(expectDefined(savedLead).name).toBe("Updated Lead Name");
    expect(expectDefined(savedLead).isActive).toBe(false);

    const savedProject = saved.projects.find((p) => p.id === TEST_IDS.newProject);
    expect(savedProject).toBeDefined();
    expect(expectDefined(savedProject).name).toBe("New Admin Project");
  });

  it("restores a deactivated user through the create branch", async () => {
    await prisma.user.update({
      where: { id: testData.head.id },
      data: { isActive: false },
    });
    const snapshot = await repo.getSnapshot();

    await prisma.user.delete({ where: { id: testData.head.id } });

    const restoredSnapshot = await repo.saveSnapshot(snapshot);
    const restoredUser = expectDefined(
      await prisma.user.findUnique({ where: { id: testData.head.id } }),
    );
    expect(restoredUser.isActive).toBe(false);
    expect(
      expectDefined(restoredSnapshot.users.find((user) => user.id === testData.head.id)).isActive,
    ).toBe(false);
  });

  it("restores a deactivated user through the update branch", async () => {
    await prisma.user.update({
      where: { id: testData.head.id },
      data: { isActive: false },
    });
    const snapshot = await repo.getSnapshot();

    await prisma.user.update({
      where: { id: testData.head.id },
      data: { isActive: true },
    });

    await repo.saveSnapshot(snapshot);
    const restoredUser = expectDefined(
      await prisma.user.findUnique({ where: { id: testData.head.id } }),
    );
    expect(restoredUser.isActive).toBe(false);
  });

  // Inverse of the update-branch deactivation pin above: a live inactive row
  // must become active when the snapshot carries isActive: true.
  it("restores a reactivated user through the update branch", async () => {
    await prisma.user.update({
      where: { id: testData.lead.id },
      data: { isActive: false },
    });

    const snapshot = await repo.getSnapshot();
    const reactivatedUsers = snapshot.users.map((u) =>
      u.id === testData.lead.id ? { ...u, isActive: true } : u,
    );

    await repo.saveSnapshot({ ...snapshot, users: reactivatedUsers });

    const restoredUser = expectDefined(
      await prisma.user.findUnique({ where: { id: testData.lead.id } }),
    );
    expect(restoredUser.isActive).toBe(true);
  });

  // Server recomputes User.name from structured parts so clients cannot persist drift.
  it("recomputes a drifted name from the structured parts on saveSnapshot", async () => {
    const snapshot = await repo.getSnapshot();

    const driftedUsers = snapshot.users.map((u) =>
      u.id === testData.lead.id
        ? {
            ...u,
            // Deliberate mismatch: name says one thing, parts say another.
            name: "TOTALLY WRONG DISPLAY NAME",
            lastName: "Иванов",
            firstName: "Пётр",
            middleName: "Сергеевич",
          }
        : u,
    );

    const saved = await repo.saveSnapshot({ ...snapshot, users: driftedUsers });

    const savedLead = expectDefined(saved.users.find((u) => u.id === testData.lead.id));
    const expected = composeName({
      lastName: "Иванов",
      firstName: "Пётр",
      middleName: "Сергеевич",
    });
    expect(savedLead.name).toBe(expected);
    expect(savedLead.name).not.toBe("TOTALLY WRONG DISPLAY NAME");

    // The persisted row (not just the returned snapshot) must also be reconciled.
    const dbLead = expectDefined(await prisma.user.findUnique({ where: { id: testData.lead.id } }));
    expect(dbLead.name).toBe(expected);
  });
});
