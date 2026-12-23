import { Logger } from "@nestjs/common";
import type { PrismaClient } from "@prisma/client";
import { type AppSettings } from "@weeklyreport/shared";

import {
  computeDeadline,
  getCurrentWeekBounds,
  parseDeadlineTime,
} from "../../../lib/business-date.js";
import { isPrismaConstraintViolation } from "../../../lib/prisma/constraint-violation.js";
import type { PolicyApplicatorService } from "../../reminders/index.js";
import { buildTransition, initialPeriodState } from "../domain/period-transition.js";
import {
  readBoundaryPeriod,
  readContainingPeriod,
  SELECT_PERIOD,
} from "./period-factory-lookup.js";
import type { EnsuredPeriod } from "./period-factory-types.js";

// The single sanctioned period-creation writer: the period-creator cron and the
// lazy login-create path both route through here, so the deadline formula and
// the coupled lifecycle write exist once (see period-dual-state spec).

const PERIOD_OVERLAP_CONSTRAINT = "Report_no_live_period_overlap";
const PRISMA_DATABASE_CONSTRAINT_ERROR_CODES = ["P2004", "P2039"] as const;

// Settings the factory reads; a structural subset of AppSettings.
export type PeriodFactorySettings = Pick<
  AppSettings,
  "periodLengthDays" | "defaultDeadlineDays" | "workingDays" | "defaultTimezone" | "deadlineTime"
>;

export type { EnsuredPeriod } from "./period-factory-types.js";

// The Prisma `report` delegate surface the factory needs.
type ReportDelegate = Pick<PrismaClient["report"], "findMany" | "create">;

// Minimal applicator seam — injected so reminder-free tests need no mock.
type ReminderApplicator = Pick<PolicyApplicatorService, "applyToPeriod" | "repairToPeriod">;

interface EnsurePeriodOptions {
  readonly settings: PeriodFactorySettings;
  readonly now: Date;
  readonly policyApplicator?: ReminderApplicator;
}

export { PeriodLifecycleIntegrityError } from "./period-factory-lookup.js";

export class PeriodOverlapError extends Error {
  constructor() {
    super("A reporting period overlaps an existing period.");
    this.name = "PeriodOverlapError";
  }
}

// The range exclusion is P2004 through Prisma's engine path and P2039 through
// adapter-pg. Scope every path by constraint identity so unrelated database
// failures still propagate unchanged.
export function isPeriodOverlapConflict(error: unknown): boolean {
  return PRISMA_DATABASE_CONSTRAINT_ERROR_CODES.some((code) =>
    isPrismaConstraintViolation(error, code, {
      index: PERIOD_OVERLAP_CONSTRAINT,
    }),
  );
}

// Best-effort: the period is the durable artifact, so failing to reconcile the
// secondary reminder schedule must NOT fail the caller. The next current-period
// access and the independent hourly pass both retry missing-rule creation.
async function materialiseReminders(
  applicator: ReminderApplicator,
  reportId: string,
  now: Date,
): Promise<void> {
  try {
    await applicator.applyToPeriod(reportId, now);
  } catch (error) {
    // Constructed here, not at module load: importing this file through the
    // period barrel must stay side-effect-free (a top-level `new Logger()`
    // couples every barrel consumer to Nest logging and breaks mocked tests).
    new Logger("PeriodFactory").warn(
      `applyToPeriod failed for period=${reportId}; missing-rule recovery will retry: ${
        error instanceof Error ? error.message : "unknown error"
      }`,
    );
  }
}

interface PeriodBounds {
  readonly periodStart: Date;
  readonly periodEnd: Date;
}

// Everything one creation attempt writes and reconciles.
interface NewPeriod extends PeriodBounds {
  readonly report: ReportDelegate;
  readonly deadline: Date;
  readonly now: Date;
  readonly policyApplicator?: ReminderApplicator;
}

async function createPeriod(args: NewPeriod): Promise<EnsuredPeriod> {
  const created = await args.report.create({
    data: {
      periodStart: args.periodStart,
      periodEnd: args.periodEnd,
      deadline: args.deadline,
      ...buildTransition("create", {
        periodStart: args.periodStart,
        now: args.now,
      }),
    },
    select: SELECT_PERIOD,
  });

  if (args.policyApplicator && created.deadline !== null) {
    await materialiseReminders(args.policyApplicator, created.id, args.now);
  }

  return {
    created: true,
    reportId: created.id,
    periodStart: created.periodStart,
    periodEnd: created.periodEnd,
    deadline: created.deadline,
    periodState: initialPeriodState(args.periodStart, args.now),
  };
}

// An exact-boundary row outranks a range that merely contains the anchor.
async function readPeriodFor(
  report: ReportDelegate,
  bounds: PeriodBounds,
  anchorDate: Date,
): Promise<EnsuredPeriod | null> {
  const exact = await readBoundaryPeriod(report, bounds.periodStart, bounds.periodEnd);
  if (exact) return exact;
  return readContainingPeriod(report, anchorDate);
}

async function recoverOverlappingCreate(
  report: ReportDelegate,
  bounds: PeriodBounds,
  anchorDate: Date,
): Promise<EnsuredPeriod> {
  const winner = await readPeriodFor(report, bounds, anchorDate);
  if (winner) return winner;
  throw new PeriodOverlapError();
}

async function createOrRecover(period: NewPeriod, anchorDate: Date): Promise<EnsuredPeriod> {
  try {
    return await createPeriod(period);
  } catch (error) {
    if (!isPeriodOverlapConflict(error)) throw error;
    // Creators converge on an exact-boundary winner first, then on a manual
    // range that committed around the anchor while this request was creating.
    return recoverOverlappingCreate(period.report, period, anchorDate);
  }
}

async function repairExistingPeriod(
  applicator: ReminderApplicator | undefined,
  period: EnsuredPeriod,
): Promise<void> {
  if (applicator && period.deadline !== null) {
    await repairReminders(applicator, period.reportId);
  }
}

// Find-or-create the draft reporting period for the week of `anchorDate` (login
// passes `now`; the scheduler passes the day after the last period's end). `now`
// bounds reminder materialisation to still-future instants.
export async function ensureCurrentPeriod(
  prisma: { report: ReportDelegate },
  anchorDate: Date,
  options: EnsurePeriodOptions,
): Promise<EnsuredPeriod> {
  const { settings, now, policyApplicator } = options;
  const { periodStart, periodEnd } = getCurrentWeekBounds(anchorDate, settings.periodLengthDays);

  const existing = await readPeriodFor(prisma.report, { periodStart, periodEnd }, anchorDate);
  if (existing) {
    await repairExistingPeriod(policyApplicator, existing);
    return existing;
  }

  const deadline = computeDeadline(periodStart, settings.defaultDeadlineDays, {
    workingDays: settings.workingDays,
    timezone: settings.defaultTimezone,
    deadlineTime: parseDeadlineTime(settings.deadlineTime),
  });
  const period = { report: prisma.report, periodStart, periodEnd, deadline, now };
  return createOrRecover(
    policyApplicator === undefined ? period : { ...period, policyApplicator },
    anchorDate,
  );
}

async function repairReminders(
  applicator: Pick<PolicyApplicatorService, "repairToPeriod">,
  reportId: string,
): Promise<void> {
  try {
    await applicator.repairToPeriod(reportId);
  } catch (error) {
    new Logger("PeriodFactory").warn(
      `repairToPeriod failed for period=${reportId}: ${
        error instanceof Error ? error.message : "unknown error"
      }`,
    );
  }
}
