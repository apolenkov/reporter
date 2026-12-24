import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { createNullLogger } from "../../../lib/logger/logger";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  publishedSnapshotFixture,
  seedTestData,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper.js";
import { RemindersPrismaRepository } from "../reminders-2/reminders.prisma-repository.js";
import { RemindersService } from "../reminders-2/reminders.service.js";
import { fakeOrganizationService, schedulerTestEnv } from "../tests/reminders-scheduler-harness.js";

const PUBLISHED_AT = new Date("2026-04-12T10:00:00.000Z");

describe("returned-section email after the period closed (integration)", () => {
  const prisma = createTestPrisma();
  let repo: RemindersPrismaRepository;
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeAll(() => {
    repo = new RemindersPrismaRepository(prisma as unknown as PrismaService);
  });

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
    await prisma.appSettings.update({
      where: { id: "singleton" },
      data: { notifyLeadOnReturnedSection: true },
    });
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  async function queueReturn() {
    const service = new RemindersService(
      repo,
      createNullLogger(),
      { enqueue: vi.fn().mockResolvedValue(undefined) },
      undefined,
      fakeOrganizationService,
      schedulerTestEnv,
    );
    const key = { reportSectionId: testData.section.id, reviewerId: testData.head.id };
    const reason = "Add the missing owner.";
    await prisma.sectionReview.create({
      data: { ...key, verdict: "changes_requested", judgedVersion: 1, comment: reason },
    });
    await service.requestReturnedSectionEmail({ ...key, sectionVersion: 1, reason });
    return { service, row: expectDefined(await prisma.returnedSectionEmail.findFirst()) };
  }

  function publishedTuple() {
    const { id: reportId, periodStart, periodEnd } = testData.report;
    return {
      status: "published",
      periodStatus: "published",
      periodState: "published",
      publishedAt: PUBLISHED_AT,
      publishedSnapshot: publishedSnapshotFixture({
        reportId,
        periodStart,
        periodEnd,
        publishedAt: PUBLISHED_AT,
      }),
    } as const;
  }

  it.each(["published", "archived"] as const)(
    "drops a waiting letter once the period is %s",
    async (state) => {
      const { service, row } = await queueReturn();
      await prisma.report.update({
        where: { id: testData.report.id },
        data:
          state === "published" ? publishedTuple() : { periodState: "archived", archived: true },
      });

      expect(await service.claimReturnedSectionEmailForSending(row.id)).toBeNull();
      expect(await prisma.returnedSectionEmail.findUnique({ where: { id: row.id } })).toBeNull();
    },
  );

  it("sends a waiting letter while a published period is reopened", async () => {
    const { service, row } = await queueReturn();
    await prisma.report.update({
      where: { id: testData.report.id },
      data: {
        ...publishedTuple(),
        periodStatus: "reopened",
        periodState: "open",
        reopenedAt: PUBLISHED_AT,
      },
    });

    expect(await service.claimReturnedSectionEmailForSending(row.id)).not.toBeNull();
  });
});
