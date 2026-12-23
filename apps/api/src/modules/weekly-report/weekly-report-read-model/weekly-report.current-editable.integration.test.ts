import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  publishedSnapshotFixture,
  type ReportSeed,
} from "../../../test-utils/prisma-test-helper/prisma-test-helper";
import { WeeklyReportPrismaRepository } from "../weekly-report/weekly-report.prisma-repository";

function resolvePeriodState(
  archived: boolean,
  periodStatus: "open" | "published" | "reopened",
): "archived" | "published" | "open" {
  if (archived) return "archived";
  if (periodStatus === "published") return "published";
  return "open";
}

// Real-Postgres counterpart to the stub where-shape test in
// weekly-report.prisma-repository.test.ts: that one pins the query, this one
// proves the resulting behaviour of `getCurrentEditableId()`.
describe("WeeklyReportPrismaRepository.getCurrentEditableId (integration)", () => {
  const prisma = createTestPrisma();
  const repository = new WeeklyReportPrismaRepository(prisma as unknown as PrismaService);

  const OLD_OPEN = "d0000000-0000-4000-a000-0000000000f1";
  const NEW_OPEN = "d0000000-0000-4000-a000-0000000000f2";
  const REOPENED = "d0000000-0000-4000-a000-0000000000f3";
  const ARCHIVED_OPEN = "d0000000-0000-4000-a000-0000000000f4";
  const FUTURE_OPEN = "d0000000-0000-4000-a000-0000000000f5";
  const PUBLISHED = "d0000000-0000-4000-a000-0000000000f6";

  async function createReport(
    id: string,
    periodStatus: "open" | "published" | "reopened",
    { periodStart, archived = false }: ReportSeed,
  ): Promise<void> {
    // Dual-state fixture: a reopened period keeps the published status
    // while `periodState` reverts to 'open'; archived flips `periodState` only.
    // Invariant: openspec/specs/period-dual-state/spec.md.
    const status = periodStatus === "open" ? "draft" : "published";
    const periodState = resolvePeriodState(archived, periodStatus);
    const publishedAt = new Date(periodStart);
    await prisma.report.create({
      data: {
        id,
        periodStart: new Date(periodStart),
        periodEnd: new Date(periodStart),
        deadline: new Date(periodStart),
        status,
        periodStatus,
        periodState,
        archived,
        ...(periodStatus !== "open"
          ? {
              publishedAt,
              ...(periodStatus === "reopened" ? { reopenedAt: publishedAt } : {}),
              publishedSnapshot: publishedSnapshotFixture({
                reportId: id,
                periodStart,
                periodEnd: periodStart,
                deadline: periodStart,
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

  it("returns the newest editable (reopened over older open) started period", async () => {
    await createReport(OLD_OPEN, "open", { periodStart: "2026-05-04T00:00:00.000Z" });
    await createReport(REOPENED, "reopened", { periodStart: "2026-05-18T00:00:00.000Z" });

    await expect(repository.getCurrentEditableId()).resolves.toBe(REOPENED);
  });

  it("prefers the newest open period when several started editable periods exist", async () => {
    await createReport(OLD_OPEN, "open", { periodStart: "2026-05-04T00:00:00.000Z" });
    await createReport(NEW_OPEN, "open", { periodStart: "2026-05-25T00:00:00.000Z" });

    await expect(repository.getCurrentEditableId()).resolves.toBe(NEW_OPEN);
  });

  it("EXCLUDES an archived row still carrying periodStatus='open' (archived:false teeth)", async () => {
    // The archived-open period is NEWER than the live open period; without the
    // archived:false filter it would win the periodStart-desc ordering and leak.
    await createReport(NEW_OPEN, "open", { periodStart: "2026-05-11T00:00:00.000Z" });
    await createReport(ARCHIVED_OPEN, "open", {
      periodStart: "2026-05-25T00:00:00.000Z",
      archived: true,
    });

    await expect(repository.getCurrentEditableId()).resolves.toBe(NEW_OPEN);
  });

  it("excludes a scheduled-future period (periodStart > now)", async () => {
    await createReport(NEW_OPEN, "open", { periodStart: "2026-05-11T00:00:00.000Z" });
    await createReport(FUTURE_OPEN, "open", { periodStart: "2099-01-01T00:00:00.000Z" });

    await expect(repository.getCurrentEditableId()).resolves.toBe(NEW_OPEN);
  });

  it("returns null with no editable period — a published-only state has NO fallback", async () => {
    await createReport(PUBLISHED, "published", { periodStart: "2026-05-18T00:00:00.000Z" });

    await expect(repository.getCurrentEditableId()).resolves.toBeNull();
  });
});
