import type { UserSession } from "@weeklyreport/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { createNullLogger } from "../../../lib/logger/logger.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  publishedSnapshotFixture,
  type ReportSeed,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper";
import { WeeklyReportPrismaRepository } from "../weekly-report/weekly-report.prisma-repository";
import { WeeklyReportService } from "../weekly-report/weekly-report.service";

function resolvePeriodState(
  archived: boolean,
  periodStatus: "open" | "published" | "reopened",
): "archived" | "published" | "open" {
  if (archived) return "archived";
  if (periodStatus === "published") return "published";
  return "open";
}

// Real-Prisma coverage for getLatestPublishedNonArchivedId (head reopen target).
describe("WeeklyReportPrismaRepository.getLatestPublishedNonArchivedId (integration)", () => {
  const prisma = createTestPrisma();
  const repository = new WeeklyReportPrismaRepository(prisma as unknown as PrismaService);

  const OLD_PUBLISHED = "e0000000-0000-4000-a000-0000000000a1";
  const NEW_PUBLISHED = "e0000000-0000-4000-a000-0000000000a2";
  const ARCHIVED_PUBLISHED = "e0000000-0000-4000-a000-0000000000a3";
  const OPEN = "e0000000-0000-4000-a000-0000000000a4";
  const TIE_LOW = "e0000000-0000-4000-a000-0000000000a5";
  const TIE_HIGH = "e0000000-0000-4000-a000-0000000000a6";
  const viewerSession: UserSession = {
    userId: "e0000000-0000-4000-a000-0000000000b1",
    email: "viewer@example.test",
    name: "Viewer",
    role: "viewer",
    viewerGroupAccess: [],
  };

  async function createReport(
    id: string,
    periodStatus: "open" | "published",
    { periodStart, archived = false }: ReportSeed,
  ): Promise<void> {
    const periodEnd = new Date(periodStart);
    const publishedAt = new Date(periodStart);
    await prisma.report.create({
      data: {
        id,
        periodStart: new Date(periodStart),
        periodEnd,
        deadline: new Date(periodStart),
        status: periodStatus === "published" ? "published" : "draft",
        periodStatus,
        // Set periodState to match periodStatus so a published row is NOT subject
        // to the partial `one_open_per_boundary` index — two published rows may
        // legitimately share a periodStart (the tie case) without colliding.
        periodState: resolvePeriodState(archived, periodStatus),
        archived,
        ...(periodStatus === "published"
          ? {
              publishedAt,
              publishedSnapshot: publishedSnapshotFixture({
                reportId: id,
                periodStart,
                periodEnd,
                deadline: periodEnd,
                publishedAt,
              }),
            }
          : {}),
      },
    });
  }

  beforeEach(async () => {
    await prisma.report.deleteMany();
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  it("returns the newest non-archived published period", async () => {
    await createReport(OLD_PUBLISHED, "published", { periodStart: "2026-05-04T00:00:00.000Z" });
    await createReport(NEW_PUBLISHED, "published", { periodStart: "2026-05-18T00:00:00.000Z" });

    await expect(repository.getLatestPublishedNonArchivedId()).resolves.toBe(NEW_PUBLISHED);
  });

  it("EXCLUDES an archived newest published row and returns the older non-archived one", async () => {
    // The archived period is NEWER; the archived:false filter must skip it so
    // a head can reopen the older non-archived published period.
    await createReport(OLD_PUBLISHED, "published", { periodStart: "2026-05-04T00:00:00.000Z" });
    await createReport(ARCHIVED_PUBLISHED, "published", {
      periodStart: "2026-05-25T00:00:00.000Z",
      archived: true,
    });

    await expect(repository.getLatestPublishedNonArchivedId()).resolves.toBe(OLD_PUBLISHED);
  });

  it("ignores non-published periods", async () => {
    await createReport(OPEN, "open", { periodStart: "2026-05-25T00:00:00.000Z" });
    await createReport(OLD_PUBLISHED, "published", { periodStart: "2026-05-04T00:00:00.000Z" });

    await expect(repository.getLatestPublishedNonArchivedId()).resolves.toBe(OLD_PUBLISHED);
  });

  it("returns null when no non-archived published period exists", async () => {
    await createReport(ARCHIVED_PUBLISHED, "published", {
      periodStart: "2026-05-18T00:00:00.000Z",
      archived: true,
    });
    await createReport(OPEN, "open", { periodStart: "2026-05-25T00:00:00.000Z" });

    await expect(repository.getLatestPublishedNonArchivedId()).resolves.toBeNull();
  });

  it("does not default to an archived-only published report", async () => {
    await createReport(ARCHIVED_PUBLISHED, "published", {
      periodStart: "2026-05-18T00:00:00.000Z",
      archived: true,
    });

    const service = new WeeklyReportService(repository, createNullLogger());
    await expect(service.getWeeklyReport(undefined, viewerSession)).resolves.toEqual({
      status: "no-period",
      report: null,
      crossGroup: null,
    });
  });

  it("breaks a same-periodStart tie deterministically by id desc", async () => {
    await createReport(TIE_LOW, "published", { periodStart: "2026-05-18T00:00:00.000Z" });
    await createReport(TIE_HIGH, "published", { periodStart: "2026-05-18T00:00:00.000Z" });

    const tiedIds = await prisma.report.findMany({
      where: { id: { in: [TIE_LOW, TIE_HIGH] } },
      orderBy: { id: "asc" },
      select: { id: true, periodStart: true },
    });
    expect(tiedIds).toEqual([
      { id: TIE_LOW, periodStart: new Date("2026-05-18T00:00:00.000Z") },
      { id: TIE_HIGH, periodStart: new Date("2026-05-18T00:00:00.000Z") },
    ]);

    await expect(repository.getLatestPublishedNonArchivedId()).resolves.toBe(TIE_HIGH);
  });
});
