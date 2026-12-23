import { describe, expect, it, vi } from "vitest";

import type { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import type { AuditLogger } from "../../../lib/audit-logger.js";
import { createNullAuditLogger } from "../../../test-utils/audit-logger.js";
import type { SnapshotAdminService } from "../../admin/index.js";
import type { AutoCarryOver, AutoCarryOverOutcome } from "../../carry-over/index.js";
import type { PolicyApplicatorService } from "../../reminders/index.js";
import { readMostRecentLivePeriod } from "../application/period-factory-lookup.js";
import {
  makeSettings,
  type ReportCreateData,
  sqlText,
} from "./period-creator.scheduler.fixtures.js";
import { PeriodCreatorScheduler } from "./period-creator.scheduler.js";

interface StubPrisma {
  $transaction: ReturnType<typeof vi.fn>;
  report: {
    findFirst: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    findMany: ReturnType<typeof vi.fn>;
    updateMany: ReturnType<typeof vi.fn>;
  };
}

function makePrismaStub(opts: {
  mostRecent: { id: string; periodEnd: Date } | null;
  createdId?: string;
  // mostRecent (orderBy) and find-by-bounds share findFirst; stub branches on orderBy.
  existingInWindow?: {
    id: string;
    periodStart: Date;
    periodEnd: Date;
    deadline: Date;
    periodState: "scheduled" | "open";
  } | null;
}): StubPrisma {
  const report = {
    findFirst: vi
      .fn()
      .mockImplementation((args?: { orderBy?: unknown }) =>
        args?.orderBy ? opts.mostRecent : (opts.existingInWindow ?? null),
      ),
    create: vi.fn().mockImplementation(({ data }: { data: ReportCreateData }) => ({
      id: opts.createdId ?? "period-new",
      periodStart: data.periodStart,
      periodEnd: data.periodEnd,
      deadline: data.deadline,
      periodState: data.periodState,
    })),
    findMany: vi.fn().mockResolvedValue([]),
    updateMany: vi.fn().mockResolvedValue({ count: 1 }),
  };
  const transactionClient = {
    $queryRaw: vi.fn((query: unknown) =>
      sqlText(query).includes('FROM "ReminderPolicy"')
        ? []
        : [
            {
              id: "period-due",
              deadline: new Date("2026-05-16T18:00:00.000Z"),
              periodState: "open",
              archived: false,
            },
          ],
    ),
    report,
    reminderRule: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
    },
  };
  return {
    $transaction: vi.fn((callback: (client: typeof transactionClient) => Promise<unknown>) =>
      callback(transactionClient),
    ),
    report,
  };
}

interface SchedulerCollaborators {
  readonly audit: unknown;
  readonly policyApplicator?: unknown;
  readonly autoCarryOver?: unknown;
}

function createScheduler(
  prisma: StubPrisma,
  admin: unknown,
  collaborators: SchedulerCollaborators,
): PeriodCreatorScheduler {
  const {
    audit,
    policyApplicator = { applyToPeriod: vi.fn(), repairToPeriod: vi.fn() },
    autoCarryOver = vi.fn().mockResolvedValue({ status: "no-source" }),
  } = collaborators;
  return new PeriodCreatorScheduler(
    prisma as unknown as PrismaService,
    admin as SnapshotAdminService,
    audit as AuditLogger,
    policyApplicator as PolicyApplicatorService,
    autoCarryOver as AutoCarryOver,
  );
}

describe("PeriodCreatorScheduler", () => {
  it("uses the canonical live lifecycle predicate for the future horizon", async () => {
    const findFirst = vi.fn().mockResolvedValue(null);

    await expect(readMostRecentLivePeriod({ findFirst })).resolves.toBeNull();

    expect(findFirst).toHaveBeenCalledWith({
      where: {
        status: "draft",
        periodStatus: "open",
        periodState: { in: ["scheduled", "open"] },
        archived: false,
      },
      orderBy: { periodStart: "desc" },
      select: { id: true, periodEnd: true },
    });
  });

  it("skip-when-disabled: autoCreatePeriods=false → no create, no audit", async () => {
    const prisma = makePrismaStub({ mostRecent: null });
    const admin = {
      getSettings: vi.fn().mockResolvedValue(makeSettings({ autoCreatePeriods: false })),
    };
    const audit = createNullAuditLogger();
    const scheduler = createScheduler(prisma, admin, { audit });

    const result = await scheduler.runOnce(new Date("2026-05-12T00:05:00Z"));

    expect(result).toEqual({ created: false, reason: "disabled" });
    expect(prisma.report.findFirst).not.toHaveBeenCalled();
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it("opens a due scheduled period when auto-create is disabled without creating a period", async () => {
    const prisma = makePrismaStub({ mostRecent: null });
    const due = {
      id: "period-due",
      periodStart: new Date("2026-05-12T00:00:00.000Z"),
      periodEnd: new Date("2026-05-18T23:59:59.999Z"),
      status: "draft",
      periodStatus: "open",
      archived: false,
      autoPublished: false,
      autoArchived: false,
      publishedAt: null,
      publishedById: null,
      reopenedAt: null,
    };
    prisma.report.findMany.mockResolvedValue([due]);
    const admin = {
      getSettings: vi.fn().mockResolvedValue(makeSettings({ autoCreatePeriods: false })),
    };
    const scheduler = createScheduler(prisma, admin, { audit: createNullAuditLogger() });

    const result = await scheduler.runOnce(new Date("2026-05-12T00:05:00Z"));

    expect(result).toEqual({ created: false, reason: "disabled" });
    expect(prisma.report.updateMany).toHaveBeenCalledWith({
      where: {
        id: due.id,
        periodState: "scheduled",
        periodStart: {
          equals: due.periodStart,
          lte: new Date("2026-05-12T00:05:00Z"),
        },
        periodEnd: due.periodEnd,
        status: "draft",
        periodStatus: "open",
        archived: false,
        autoPublished: false,
        autoArchived: false,
        publishedAt: null,
        publishedById: null,
        reopenedAt: null,
      },
      data: {
        periodState: "open",
        status: "draft",
        periodStatus: "open",
        archived: false,
        autoPublished: false,
        autoArchived: false,
        publishedAt: null,
        publishedById: null,
        reopenedAt: null,
      },
    });
    expect(prisma.report.findFirst).not.toHaveBeenCalled();
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it("reconciles carry-over for open periods when auto-create is disabled", async () => {
    const prisma = makePrismaStub({ mostRecent: null });
    // The flip pass queries periodState:"scheduled" (no due rows); the
    // reconcile pass queries periodState:"open".
    prisma.report.findMany.mockImplementation((args: { where?: { periodState?: unknown } }) =>
      args.where?.periodState === "open" ? [{ id: "open-1" }] : [],
    );
    const admin = {
      getSettings: vi.fn().mockResolvedValue(makeSettings({ autoCreatePeriods: false })),
    };
    const autoCarryOver = vi
      .fn<(targetReportId: string) => Promise<AutoCarryOverOutcome>>()
      .mockResolvedValue({
        status: "completed",
        sourceReportId: "source-1",
        targetReportId: "target-1",
        authorCount: 1,
      });
    const scheduler = createScheduler(prisma, admin, {
      audit: createNullAuditLogger(),
      autoCarryOver,
    });

    const result = await scheduler.runOnce(new Date("2026-05-12T00:05:00Z"));

    expect(result).toEqual({ created: false, reason: "disabled" });
    expect(autoCarryOver.mock.calls.map((call) => call[0])).toEqual(["open-1"]);
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it("fire-when-eligible: prev period ended in the past → creates new Period + emits audit", async () => {
    // Previous period ended last Sunday; today is Monday → create next period.
    const prisma = makePrismaStub({
      mostRecent: {
        id: "period-old",
        periodEnd: new Date("2026-05-10T23:59:59.999Z"),
      },
      createdId: "period-new-1",
    });
    const admin = {
      getSettings: vi.fn().mockResolvedValue(makeSettings()),
    };
    const audit = {
      ...createNullAuditLogger(),
      periodAutoCreate: vi.fn(),
    };
    const scheduler = createScheduler(prisma, admin, { audit });

    const result = await scheduler.runOnce(new Date("2026-05-12T00:05:00Z"));

    expect(result).toMatchObject({ created: true, periodId: "period-new-1" });
    expect(prisma.report.create).toHaveBeenCalledTimes(1);
    // The state column is written on create; here periodStart is "this
    // week's Monday" which is <= now, so the period lands as 'open'.
    expect(prisma.report.create.mock.calls).toMatchObject([[{ data: { periodState: "open" } }]]);
    expect(audit.periodAutoCreate).toHaveBeenCalledTimes(1);
    expect(audit.periodAutoCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        periodId: "period-new-1",
        from: null,
        to: "open",
      }),
    );
  });

  it("runs the SCHEDULED→OPEN flip (reads due scheduled rows) at the top of the tick", async () => {
    const prisma = makePrismaStub({
      mostRecent: {
        id: "period-future",
        // The most-recent period ends in the future, so no create happens.
        // The flip still runs first.
        periodEnd: new Date("2026-05-30T23:59:59.999Z"),
      },
    });
    const admin = {
      getSettings: vi.fn().mockResolvedValue(makeSettings()),
    };
    const audit = {
      ...createNullAuditLogger(),
      periodAutoCreate: vi.fn(),
    };
    const scheduler = createScheduler(prisma, admin, { audit });

    await scheduler.runOnce(new Date("2026-05-12T00:05:00Z"));

    // The flip queries the due scheduled rows in a deterministic order; the
    // per-row update behaviour is covered by the focused tests below.
    expect(prisma.report.findMany).toHaveBeenNthCalledWith(1, {
      where: {
        periodState: "scheduled",
        periodStart: { lte: new Date("2026-05-12T00:05:00Z") },
      },
      orderBy: [{ periodStart: "asc" }, { id: "asc" }],
      select: {
        id: true,
        periodStart: true,
        periodEnd: true,
        status: true,
        periodStatus: true,
        archived: true,
        autoPublished: true,
        autoArchived: true,
        publishedAt: true,
        publishedById: true,
        reopenedAt: true,
      },
    });
  });

  it("reconciles carry-over for every fresh-open period, then the just-created one", async () => {
    const prisma = makePrismaStub({
      mostRecent: {
        id: "period-old",
        periodEnd: new Date("2026-05-10T23:59:59.999Z"),
      },
      createdId: "period-new-1",
    });
    // flipDueScheduledToOpen queries periodState:"scheduled" (no due rows);
    // the reconcile pass queries periodState:"open" — TWO open periods, the
    // multi-flip case a latest-only implementation would miss.
    prisma.report.findMany.mockImplementation((args: { where?: { periodState?: unknown } }) =>
      args.where?.periodState === "open" ? [{ id: "open-1" }, { id: "open-2" }] : [],
    );
    const admin = { getSettings: vi.fn().mockResolvedValue(makeSettings()) };
    const autoCarryOver = vi
      .fn<(targetReportId: string) => Promise<AutoCarryOverOutcome>>()
      .mockResolvedValue({
        status: "completed",
        sourceReportId: "source-1",
        targetReportId: "target-1",
        authorCount: 1,
      });
    const scheduler = createScheduler(prisma, admin, {
      audit: createNullAuditLogger(),
      autoCarryOver,
    });

    const result = await scheduler.runOnce(new Date("2026-05-12T00:05:00Z"));

    expect(result).toMatchObject({ created: true, periodId: "period-new-1" });
    // Every open period reconciled, and the same-tick open-born creation too.
    expect(autoCarryOver.mock.calls.map((call) => call[0])).toEqual([
      "open-1",
      "open-2",
      "period-new-1",
    ]);
    // The reconcile query excludes reopened (periodStatus) and archived rows.
    expect(prisma.report.findMany).toHaveBeenCalledWith({
      where: { periodState: "open", periodStatus: "open", archived: false },
      select: { id: true },
    });
  });

  it("a scheduled-born creation does not fire carry-over at mint time", async () => {
    const prisma = makePrismaStub({
      mostRecent: {
        id: "period-old",
        // Ends exactly now (Sunday 23:59:59.999): the create proceeds, but
        // the Monday-anchored next periodStart is still in the future →
        // minted 'scheduled'.
        periodEnd: new Date("2026-05-17T23:59:59.999Z"),
      },
      createdId: "period-new-1",
    });
    const admin = { getSettings: vi.fn().mockResolvedValue(makeSettings()) };
    const autoCarryOver = vi.fn().mockResolvedValue({
      status: "completed",
      sourceReportId: "source-1",
      targetReportId: "target-1",
      authorCount: 1,
    });
    const scheduler = createScheduler(prisma, admin, {
      audit: createNullAuditLogger(),
      autoCarryOver,
    });

    const result = await scheduler.runOnce(new Date("2026-05-17T23:59:59.999Z"));

    expect(result).toMatchObject({
      created: true,
      periodState: "scheduled",
    });
    // No open periods in the stub and the creation is scheduled-born: the
    // carry for it happens later, at its scheduled→open flip.
    expect(autoCarryOver).not.toHaveBeenCalled();
  });

  it("policyApplicator.applyToPeriod called once when period is created", async () => {
    const prisma = makePrismaStub({
      mostRecent: {
        id: "period-old",
        periodEnd: new Date("2026-05-10T23:59:59.999Z"),
      },
      createdId: "period-td06",
    });
    const admin = { getSettings: vi.fn().mockResolvedValue(makeSettings()) };
    const policyApplicator = {
      applyToPeriod: vi.fn().mockResolvedValue(undefined),
    };
    const scheduler = createScheduler(prisma, admin, {
      audit: createNullAuditLogger(),
      policyApplicator,
    });

    const result = await scheduler.runOnce(new Date("2026-05-12T00:05:00Z"));

    expect(result).toMatchObject({ created: true, periodId: "period-td06" });
    expect(policyApplicator.applyToPeriod).toHaveBeenCalledTimes(1);
    // The factory delegates with `now` so the applicator can drop elapsed
    // instants; the scheduler creates future periods, so nothing is dropped.
    expect(policyApplicator.applyToPeriod).toHaveBeenCalledWith("period-td06", expect.any(Date));
  });

  it("idempotent: future period already exists → skip, no create, no audit", async () => {
    const prisma = makePrismaStub({
      mostRecent: {
        id: "period-current",
        periodEnd: new Date("2026-05-17T23:59:59.999Z"), // ends in the future
      },
    });
    const admin = {
      getSettings: vi.fn().mockResolvedValue(makeSettings()),
    };
    const audit = {
      ...createNullAuditLogger(),
      periodAutoCreate: vi.fn(),
    };
    const scheduler = createScheduler(prisma, admin, { audit });

    const result = await scheduler.runOnce(new Date("2026-05-12T00:05:00Z"));

    expect(result).toEqual({
      created: false,
      reason: "future-period-exists",
    });
    expect(prisma.report.create).not.toHaveBeenCalled();
    expect(audit.periodAutoCreate).not.toHaveBeenCalled();
  });

  it("treats a distinct range-overlap conflict as a safe create skip", async () => {
    const prisma = makePrismaStub({
      mostRecent: {
        id: "period-old",
        periodEnd: new Date("2026-05-10T23:59:59.999Z"),
      },
    });
    prisma.report.create.mockRejectedValue({
      code: "P2039",
      message:
        'Database error. Code: `23P01`. Message: `conflicting key value violates exclusion constraint "Report_no_live_period_overlap"`',
      meta: {
        driverAdapterError: {
          cause: {
            kind: "postgres",
            originalCode: "23P01",
            originalMessage:
              'conflicting key value violates exclusion constraint "Report_no_live_period_overlap"',
          },
        },
      },
    });
    const audit = {
      ...createNullAuditLogger(),
      periodAutoCreate: vi.fn(),
    };
    const scheduler = createScheduler(
      prisma,
      { getSettings: vi.fn().mockResolvedValue(makeSettings()) },
      { audit },
    );

    await expect(scheduler.runOnce(new Date("2026-05-12T00:05:00Z"))).resolves.toEqual({
      created: false,
      reason: "future-period-exists",
    });
    expect(audit.periodAutoCreate).not.toHaveBeenCalled();
  });
});
