import type { Prisma } from "@prisma/client";
import type { UserSession } from "@weeklyreport/shared";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service";
import { createNullLogger } from "../../../../lib/logger/logger.js";
import { STATUS_GRAPH_ADVISORY_LOCK_KEY } from "../../../../lib/saml-env-keys/status-graph-lock.js";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
  publishedSnapshotFixture,
} from "../../../../test-utils/prisma-test-helper/prisma-test-helper";
import { WeeklyReportPrismaRepository } from "../../../weekly-report/weekly-report/weekly-report.prisma-repository.js";
import {
  type AnalyticsCacheInvalidator,
  PeriodScopeError,
  PeriodService,
  type ReopenPolicyReader,
} from "../../application/period.service";
import { NOOP_PERIOD_TELEMETRY } from "../../application/period-telemetry.port.js";
import { PeriodPrismaRepository } from "./period.prisma-repository";

const ADVISORY_WAIT_TIMEOUT_MS = 2000;
const ADVISORY_POLL_INTERVAL_MS = 10;

const noopInvalidate: AnalyticsCacheInvalidator = () => Promise.resolve();
const noGatingReopenPolicy: ReopenPolicyReader = () =>
  Promise.resolve({ allowReopenAfterPublish: true, reopenWindowHours: 0 });

function reopenedPeriodState(periodStatus: "published" | "reopened"): "open" | "published" {
  if (periodStatus === "reopened") return "open";
  return "published";
}

// Real-Prisma coverage for the single-active-reopen guard: the reopened marker
// (`periodStatus='reopened'`, `archived=false`) is matched and archived rows
// skipped; a head cannot reopen the next-latest while an admin can (recovery).
describe("PeriodService single-active-reopen guard (integration)", () => {
  const prisma = createTestPrisma();
  const repository = new PeriodPrismaRepository(
    prisma as unknown as PrismaService,
    new WeeklyReportPrismaRepository(prisma as unknown as PrismaService),
  );
  const service = new PeriodService(
    repository,
    { invalidateAll: noopInvalidate },
    { getSettings: noGatingReopenPolicy },
    NOOP_PERIOD_TELEMETRY,
    createNullLogger(),
  );

  const PUBLISHED_A = "f0000000-0000-4000-a000-0000000000b1";
  const PUBLISHED_B = "f0000000-0000-4000-a000-0000000000b2";
  const GROUP = "f0000000-0000-4000-a000-0000000000b4";
  const LEAD = "00000000-0000-4000-8000-0000000000c2";

  const headSession: UserSession = {
    userId: "00000000-0000-4000-8000-0000000000c1",
    email: "single-active-reopen-head@test.local",
    name: "Department Head",
    role: "head",
    activeReportId: null,
    activeReportSectionId: null,
  };
  const adminSession: UserSession = {
    ...headSession,
    userId: "00000000-0000-4000-8000-0000000000c9",
    role: "admin",
  };

  async function createReport(
    id: string,
    periodStatus: "published" | "reopened",
    periodStart: string,
  ): Promise<void> {
    await prisma.report.create({
      data: {
        id,
        periodStart: new Date(periodStart),
        periodEnd: new Date(periodStart),
        deadline: new Date(periodStart),
        // A reopened period keeps the published status but reverts the
        // canonical periodState to 'open' (the reopen transition's asymmetry).
        status: "published",
        periodStatus,
        periodState: reopenedPeriodState(periodStatus),
        publishedAt: new Date(periodStart),
        ...(periodStatus === "reopened" ? { reopenedAt: new Date(periodStart) } : {}),
        archived: false,
        publishedSnapshot: publishedSnapshotFixture({
          reportId: id,
          periodStart,
          periodEnd: periodStart,
          deadline: periodStart,
          publishedAt: periodStart,
        }),
      },
    });
  }

  async function createSubmittedSection(reportId: string) {
    await prisma.reportingGroup.upsert({
      where: { id: GROUP },
      update: {},
      create: { id: GROUP, name: "Single Reopen Group" },
    });
    await prisma.user.upsert({
      where: { id: headSession.userId },
      update: {},
      create: {
        id: headSession.userId,
        email: headSession.email,
        name: headSession.name,
        lastName: "Head",
        firstName: "Department",
        role: "head",
        samlId: "single-active-reopen-head",
        reportingGroupId: GROUP,
      },
    });
    await prisma.user.upsert({
      where: { id: LEAD },
      update: {},
      create: {
        id: LEAD,
        email: "single-active-reopen-lead@test.local",
        name: "Department Lead",
        lastName: "Lead",
        firstName: "Department",
        role: "lead",
        samlId: "single-active-reopen-lead",
        reportingGroupId: GROUP,
      },
    });
    return prisma.reportSection.create({
      data: {
        reportId,
        authorId: LEAD,
        status: "submitted",
        submittedAt: new Date("2026-05-18T12:00:00.000Z"),
      },
    });
  }

  async function createOpenReport(id: string, periodStart: string) {
    await prisma.report.create({
      data: {
        id,
        periodStart: new Date(periodStart),
        periodEnd: new Date(periodStart),
        deadline: new Date(periodStart),
        status: "draft",
        periodState: "open",
        periodStatus: "open",
      },
    });
    await createSubmittedSection(id);
  }

  async function readPeriodState(reportId: string) {
    return {
      report: await prisma.report.findUniqueOrThrow({
        where: { id: reportId },
      }),
      sections: await prisma.reportSection.findMany({
        where: { reportId },
        orderBy: { id: "asc" },
      }),
      requests: await prisma.reopenRequest.findMany({
        where: { reportSection: { reportId } },
        orderBy: { id: "asc" },
      }),
      rules: await prisma.reminderRule.findMany({
        where: { reportId },
        orderBy: { id: "asc" },
      }),
    };
  }

  function pauseReopenAfterGates() {
    const ready = Promise.withResolvers<undefined>();
    const resume = Promise.withResolvers<undefined>();
    const pausedService = new PeriodService(
      repository,
      { invalidateAll: noopInvalidate },
      {
        getSettings: async () => {
          ready.resolve(undefined);
          await resume.promise;
          return { allowReopenAfterPublish: true, reopenWindowHours: 0 };
        },
      },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );
    return {
      service: pausedService,
      ready: ready.promise,
      resume: () => {
        resume.resolve(undefined);
      },
    };
  }

  beforeEach(async () => {
    await prisma.report.deleteMany();
  });

  afterAll(async () => {
    await cleanDatabase();
    await disconnectTestPrisma();
  });

  it("rejects an older Head reopen when a Head publication is still committing as the reopen starts, with no reminder policies", async () => {
    await prisma.reminderPolicy.deleteMany();
    expect(await prisma.reminderPolicy.count()).toBe(0);
    await createOpenReport(PUBLISHED_A, "2026-05-18T00:00:00.000Z");
    await service.publishPeriod(PUBLISHED_A, headSession);
    await createOpenReport(PUBLISHED_B, "2026-05-25T00:00:00.000Z");
    const before = await readPeriodState(PUBLISHED_A);
    const reopen = pauseReopenAfterGates();
    const publishWritten = Promise.withResolvers<undefined>();
    const commitPublish = Promise.withResolvers<undefined>();
    const transaction = prisma.$transaction.bind(prisma);
    // Holds the publication open after all of its writes, just before commit.
    const pausingPrisma = new Proxy(prisma, {
      get(target, property): unknown {
        if (property !== "$transaction") return Reflect.get(target, property, target) as unknown;
        return (operation: (tx: Prisma.TransactionClient) => Promise<unknown>) =>
          transaction(async (tx) => {
            const result = await operation(tx);
            publishWritten.resolve(undefined);
            await commitPublish.promise;
            return result;
          });
      },
    }) as unknown as PrismaService;
    const publishingService = new PeriodService(
      new PeriodPrismaRepository(
        pausingPrisma,
        new WeeklyReportPrismaRepository(prisma as unknown as PrismaService),
      ),
      { invalidateAll: noopInvalidate },
      { getSettings: noGatingReopenPolicy },
      NOOP_PERIOD_TELEMETRY,
      createNullLogger(),
    );
    const reopenState = { finished: false };
    const reopenOutcome = reopen.service.reopenPeriod(PUBLISHED_A, headSession).then(
      () => {
        reopenState.finished = true;
        return null;
      },
      (error: unknown) => {
        reopenState.finished = true;
        return error;
      },
    );
    let publishOutcome: Promise<unknown> | undefined;
    try {
      // A is still the latest published when the reopen passes its gates.
      await reopen.ready;
      publishOutcome = publishingService.publishPeriod(PUBLISHED_B, headSession);
      await publishWritten.promise;
      reopen.resume();
      // Unserialized, the reopen commits now; serialized, it waits on the lane.
      const waitForPendingAdvisoryLock = async (): Promise<void> => {
        const deadline = Date.now() + ADVISORY_WAIT_TIMEOUT_MS;
        while (Date.now() < deadline && !reopenState.finished) {
          const rows = await prisma.$queryRaw<{ waiting: boolean }[]>`
            SELECT EXISTS (
              SELECT 1 FROM pg_locks
              WHERE locktype = 'advisory'
                AND NOT granted
                AND database = (
                  SELECT oid FROM pg_database WHERE datname = current_database()
                )
                AND classid = 0
                AND objid = ${STATUS_GRAPH_ADVISORY_LOCK_KEY}::bigint::oid
                AND objsubid = 1
            ) AS waiting
          `;
          if (expectDefined(rows[0]).waiting) return;
          await new Promise((resolve) => setTimeout(resolve, ADVISORY_POLL_INTERVAL_MS));
        }
      };
      await waitForPendingAdvisoryLock();
    } finally {
      reopen.resume();
      commitPublish.resolve(undefined);
      await Promise.allSettled([reopenOutcome, publishOutcome]);
    }

    await expect(publishOutcome).resolves.toEqual({
      success: true,
      reportId: PUBLISHED_B,
    });
    expect(await reopenOutcome).toBeInstanceOf(PeriodScopeError);
    expect(await prisma.report.count({ where: { periodStatus: "reopened" } })).toBe(0);
    expect(await readPeriodState(PUBLISHED_A)).toEqual(before);
  });

  it("lets an admin reopen a second period while one is reopened (recovery path)", async () => {
    await createReport(PUBLISHED_A, "published", "2026-05-18T00:00:00.000Z");
    await createReport(PUBLISHED_B, "published", "2026-05-11T00:00:00.000Z");

    await service.reopenPeriod(PUBLISHED_A, headSession);

    await expect(service.reopenPeriod(PUBLISHED_B, adminSession)).resolves.toEqual({
      success: true,
      reportId: PUBLISHED_B,
    });
    const b = await prisma.report.findUnique({ where: { id: PUBLISHED_B } });
    expect(b?.periodStatus).toBe("reopened");
  });
});
