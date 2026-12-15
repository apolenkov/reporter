import { randomUUID } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  publishedSnapshotFixture,
  seedTestData,
  TEST_IDS,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper";
import { listPeriodsByState } from "./admin-period.queries";

// Admin Periods must report the same progress as the weekly read model
// (`weekly-progress-denominator`): leads, not section rows.
describe("listPeriodsByState progress (integration)", () => {
  const prisma = createTestPrisma();
  let testData: Awaited<ReturnType<typeof seedTestData>>;

  beforeEach(async () => {
    await cleanDatabase();
    testData = await seedTestData(prisma);
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  const listOnly = async (state: "open" | "published") => {
    const [row] = await listPeriodsByState(prisma as never, {
      states: [state],
      limit: 10,
    });
    return row;
  };

  it("counts expected active leads, not section rows", async () => {
    await prisma.reportSection.update({
      where: { id: testData.section.id },
      data: { status: "submitted" },
    });
    await prisma.user.createMany({
      data: [
        {
          email: "lead2@test.local",
          name: "Lead 2",
          lastName: "Two",
          firstName: "Lead",
          role: "lead",
          samlId: "lead-test-2",
        },
        {
          email: "gone@test.local",
          name: "Gone",
          lastName: "Gone",
          firstName: "Lead",
          role: "lead",
          samlId: "lead-gone",
          isActive: false,
        },
      ],
    });
    const gone = await prisma.user.findUniqueOrThrow({
      where: { email: "gone@test.local" },
    });
    await prisma.reportSection.create({
      data: {
        reportId: testData.report.id,
        authorId: gone.id,
        status: "submitted",
      },
    });

    const row = await listOnly("open");

    expect(row).toMatchObject({ submittedCount: 1, totalCount: 2 });
  });

  it("uses the frozen snapshot authors for a published period", async () => {
    await prisma.reportSection.update({
      where: { id: testData.section.id },
      data: { status: "submitted" },
    });
    // A lead who joined after publication: live counting would give 2.
    await prisma.user.create({
      data: {
        email: "late@test.local",
        name: "Late",
        lastName: "Late",
        firstName: "Lead",
        role: "lead",
        samlId: "lead-late",
      },
    });
    const publishedAt = new Date("2026-04-14T10:00:00.000Z");
    await prisma.report.update({
      where: { id: testData.report.id },
      data: {
        status: "published",
        periodStatus: "published",
        periodState: "published",
        publishedAt,
        publishedSnapshot: publishedSnapshotFixture({
          reportId: testData.report.id,
          periodStart: testData.report.periodStart,
          periodEnd: testData.report.periodEnd,
          publishedAt,
          sectionOwners: [
            {
              reportSectionId: testData.section.id,
              authorId: TEST_IDS.lead,
              authorName: "Test Lead 1",
              groupId: TEST_IDS.group,
              groupName: "Test Group",
            },
          ],
        }),
      },
    });

    const row = await listOnly("published");

    expect(row).toMatchObject({ submittedCount: 1, totalCount: 1 });
  });

  // C0455: a keyset cursor, so unarchiving a listed row cannot shift page 2.
  it("pages the archive by cursor and survives an unarchive between pages", async () => {
    const dayMs = 24 * 3600 * 1000;
    const weekMs = 7 * dayMs;
    const base = Date.UTC(2024, 0, 1);
    // Published rows need publishedAt and a matching snapshot (CHECK constraints).
    await prisma.report.createMany({
      data: Array.from({ length: 51 }, (_, i) => {
        const periodStart = new Date(base + i * weekMs);
        const periodEnd = new Date(base + i * weekMs + 6 * dayMs);
        const publishedAt = new Date(base + i * weekMs + 7 * dayMs);
        const id = randomUUID();
        return {
          id,
          periodStart,
          periodEnd,
          deadline: new Date(base + i * weekMs + 4 * dayMs),
          status: "published" as const,
          periodStatus: "published" as const,
          periodState: "archived" as const,
          archived: true,
          publishedAt,
          publishedSnapshot: publishedSnapshotFixture({
            reportId: id,
            periodStart,
            periodEnd,
            publishedAt,
          }),
        };
      }),
    });
    const states = ["archived" as const];

    const first = await listPeriodsByState(prisma as never, {
      states,
      limit: 50,
    });
    const [head] = first;
    const last = first[first.length - 1];
    expect(first).toHaveLength(50);
    if (!head || !last) throw new Error("archive page is empty");
    await prisma.report.update({
      where: { id: head.id },
      data: { periodState: "published", archived: false },
    });
    const second = await listPeriodsByState(prisma as never, {
      states,
      cursor: { periodStart: last.periodStart, id: last.id },
      limit: 50,
    });

    expect(second.map((row) => row.periodStart.getTime())).toEqual([base]);
  });
});
