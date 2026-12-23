import { Inject, Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import type { Prisma, PrismaClient } from "@prisma/client";
import { MS_PER_DAY } from "@weeklyreport/shared";

import { PrismaService } from "../../../infrastructure/prisma/prisma.service";
import { AUDIT_LOGGER, type AuditLogger } from "../../../lib/audit-logger.js";
import { SnapshotAdminService } from "../../admin/index.js";
import { type AutoCarryOver, runAutoCarryOverWithRetry } from "../../carry-over/index.js";
import { PolicyApplicatorService } from "../../reminders/index.js";
import {
  lockAllReminderPolicies,
  synchronizeReminderRulesForReport,
} from "../../reminders/index.js";
import type { EnsuredPeriod, PeriodFactorySettings } from "../application/period-factory.js";
import { ensureCurrentPeriod, PeriodOverlapError } from "../application/period-factory.js";
import { readMostRecentLivePeriod } from "../application/period-factory-lookup.js";
import { buildTransition } from "../domain/period-transition.js";

// The `report` delegate methods the scheduled→open flip needs.
type FlipReportDelegate = Pick<PrismaClient["report"], "findMany" | "updateMany">;

interface FlipPrisma {
  readonly report: FlipReportDelegate;
  readonly $transaction: <T>(callback: (tx: Prisma.TransactionClient) => Promise<T>) => Promise<T>;
}

interface DuePeriod {
  readonly id: string;
  readonly periodStart: Date;
  readonly periodEnd: Date;
}

function findDueScheduled(report: FlipReportDelegate, now: Date): Promise<DuePeriod[]> {
  return report.findMany({
    where: { periodState: "scheduled", periodStart: { lte: now } },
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
}

// Re-assert the selected scheduling boundary and complete draft lifecycle in
// the WHERE. An admin can move a period into the future after the due scan;
// that write must win instead of being overwritten by the cron flip.
function openScheduledPeriod(prisma: FlipPrisma, row: DuePeriod, now: Date): Promise<number> {
  return prisma.$transaction(async (tx) => {
    const policies = await lockAllReminderPolicies(tx);
    const result = await tx.report.updateMany({
      where: {
        id: row.id,
        periodState: "scheduled",
        periodStart: { equals: row.periodStart, lte: now },
        periodEnd: row.periodEnd,
        status: "draft",
        periodStatus: "open",
        archived: false,
        autoPublished: false,
        autoArchived: false,
        publishedAt: null,
        publishedById: null,
        reopenedAt: null,
      },
      data: buildTransition("open", {}),
    });
    if (result.count === 1) {
      await synchronizeReminderRulesForReport(tx, policies, { reportId: row.id, now });
    }
    return result.count;
  });
}

export async function flipDueScheduledToOpen(
  prisma: FlipPrisma,
  now: Date,
  logger: Pick<Logger, "log" | "warn">,
): Promise<void> {
  const due = await findDueScheduled(prisma.report, now);

  for (const row of due) {
    const count = await openScheduledPeriod(prisma, row, now);
    if (count === 0) {
      logger.log(
        `scheduled→open skipped period=${row.id}: transitioned away from scheduled by a concurrent writer`,
      );
    }
  }
}

type PeriodTickOutcome =
  | { created: false; reason: "disabled" | "future-period-exists" }
  | {
      created: true;
      periodId: string;
      periodStart: Date;
      periodEnd: Date;
      deadline: Date;
      periodState: "scheduled" | "open";
    };

const FUTURE_PERIOD_EXISTS = "future-period-exists" as const;

export const PERIOD_AUTO_CARRY_OVER = Symbol("PeriodAutoCarryOver");

// `@Cron`, not a repeatable queue job: one idempotent write per day does not
// need queue retry, retention, or DLQ machinery.
@Injectable()
export class PeriodCreatorScheduler {
  private readonly logger = new Logger(PeriodCreatorScheduler.name);

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(SnapshotAdminService)
    private readonly snapshotAdminService: SnapshotAdminService,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLogger,
    @Inject(PolicyApplicatorService)
    private readonly policyApplicator: PolicyApplicatorService,
    @Inject(PERIOD_AUTO_CARRY_OVER)
    private readonly autoCarryOver: AutoCarryOver,
  ) {}

  // Sweeps every open period, not just rows this tick flipped, so a transiently
  // failed carry is retried; carry follows a period BECOMING open, which
  // `autoCreatePeriods` does not govern. See specs/period-scheduler-wiring.
  private async reconcileCarryOver(): Promise<void> {
    const openPeriods = await this.prisma.report.findMany({
      where: { periodState: "open", periodStatus: "open", archived: false },
      select: { id: true },
    });
    for (const period of openPeriods) {
      await runAutoCarryOverWithRetry(this.autoCarryOver, period.id);
    }
  }

  // One global reconciliation tick at 00:05 UTC keeps lifecycle transitions
  // deterministic and avoids the 00:00 backup boundary.
  @Cron("5 0 * * *", { timeZone: "UTC" })
  async runDaily(): Promise<void> {
    await this.runOnce(new Date());
  }

  // Test seam: takes `now` so the tick can be driven deterministically, and
  // returns an outcome object so tests need not scrape audit calls.
  async runOnce(now: Date): Promise<PeriodTickOutcome> {
    const settings = await this.snapshotAdminService.getSettings();

    // Periods minted ahead of time on an earlier tick become open here, before
    // any create decision is made against the table.
    await flipDueScheduledToOpen(this.prisma, now, this.logger);
    await this.reconcileCarryOver();

    if (!settings.autoCreatePeriods) {
      return { created: false, reason: "disabled" };
    }

    const result = await this.ensureNextPeriod(now, settings);

    // Null: nothing to create (see ensureNextPeriod). Not created: a concurrent
    // login-create won the boundary and owns the log and the audit line. Both
    // report a no-op.
    if (!result?.created) {
      return { created: false, reason: FUTURE_PERIOD_EXISTS };
    }

    return this.announceCreatedPeriod(result);
  }

  // Null when the horizon is already covered or the computed range overlaps.
  private async ensureNextPeriod(
    now: Date,
    settings: PeriodFactorySettings,
  ): Promise<EnsuredPeriod | null> {
    const mostRecent = await readMostRecentLivePeriod(this.prisma.report);

    if (mostRecent && mostRecent.periodEnd.getTime() > now.getTime()) {
      return null;
    }

    // The factory owns deadline math, the lifecycle field set and reminder
    // materialisation, so this path stays identical to the lazy login-create;
    // an empty table falls back to `now` as the anchor.
    return ensureCurrentPeriod(
      this.prisma,
      mostRecent ? new Date(mostRecent.periodEnd.getTime() + MS_PER_DAY) : now,
      { settings, now, policyApplicator: this.policyApplicator },
    ).catch((error: unknown): null => {
      if (!(error instanceof PeriodOverlapError)) throw error;
      this.logger.warn("auto-create skipped: the computed period overlaps an existing range");
      return null;
    });
  }

  private async announceCreatedPeriod(result: EnsuredPeriod): Promise<PeriodTickOutcome> {
    this.logger.log(
      `auto-create period=${result.reportId} state=${result.periodState} (${result.periodStart.toISOString()} → ${result.periodEnd.toISOString()})`,
    );
    // A freshly minted period always carries a deadline; null can only mean
    // schema drift between the factory and this audit call — fail loud.
    if (result.deadline === null) {
      throw new Error("Auto-created period unexpectedly has no deadline.");
    }

    await this.recordAutoCreate(result, result.deadline);

    return {
      created: true,
      periodId: result.reportId,
      periodStart: result.periodStart,
      periodEnd: result.periodEnd,
      deadline: result.deadline,
      periodState: result.periodState,
    };
  }

  private async recordAutoCreate(result: EnsuredPeriod, deadline: Date): Promise<void> {
    this.auditLogger.periodAutoCreate({
      periodId: result.reportId,
      periodStart: result.periodStart.toISOString(),
      periodEnd: result.periodEnd.toISOString(),
      deadline: deadline.toISOString(),
      from: null,
      to: result.periodState,
    });

    // A period minted open THIS tick post-dates the reconcile pass above; a
    // scheduled-born one is picked up by a later tick's flip + reconcile.
    if (result.periodState === "open") {
      await runAutoCarryOverWithRetry(this.autoCarryOver, result.reportId);
    }
  }
}
