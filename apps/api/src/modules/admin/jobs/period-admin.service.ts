import {
  type AdminCreatePeriodManualInput,
  type AdminCreatePeriodManualResult,
  adminCreatePeriodManualResultSchema,
  adminCreatePeriodManualSchema,
  type AdminUpdatePeriodManualInput,
  type AdminUpdatePeriodManualResult,
  adminUpdatePeriodManualSchema,
  type AppSettings,
  appSettingsSchema,
  omitUndefinedProperties,
  type PeriodListBucket,
  type PeriodListItem,
  type PeriodState,
} from "@weeklyreport/shared";

import { computeDeadline } from "../../../lib/business-date.js";
import type { AppLogger } from "../../../lib/logger/logger";
import { initialPeriodState } from "../../period/index.js";
import {
  AdminPeriodNotFoundError,
  AdminPeriodOverlapError,
  type AdminRepository,
  type PeriodListCursor,
} from "../admin-reopen-request-lifecycle/admin-shared";
import {
  assertEnvelopeEditable,
  computePeriodPatch,
  deadlineTimeFromSetting,
  defaultPeriodEnd,
  overlapMessage,
  type PeriodPatchData,
  type PeriodPatchDiff,
  resolveBucketStates,
  toPeriodListItem,
  toUpdateManualResult,
} from "./period-admin.envelope.js";

const DEFAULT_PERIOD_LIST_LIMIT = 50;
const MAX_PERIOD_LIST_LIMIT = 200;

type NewManualPeriod = Parameters<AdminRepository["createPeriodManual"]>[0];
type ExistingPeriod = NonNullable<Awaited<ReturnType<AdminRepository["readPeriodById"]>>>;
type UpdatedPeriod = Awaited<ReturnType<AdminRepository["updatePeriodManual"]>>;

// A reversed envelope is reported through the overlap error so create and
// patch surface one message shape for an unusable range.
function assertEndNotBeforeStart(periodStart: Date, periodEnd: Date): void {
  if (periodEnd.getTime() < periodStart.getTime()) {
    throw new AdminPeriodOverlapError(
      `periodEnd (${periodEnd.toISOString()}) is before periodStart (${periodStart.toISOString()}).`,
    );
  }
}

// Manual-create defaults mirror the scheduler's date math. Load-bearing order:
// the envelope resolves and validates BEFORE the deadline is computed, so a
// reversed range surfaces as the overlap error, not a computeDeadline error.
function resolveManualPeriodEnvelope(
  input: AdminCreatePeriodManualInput,
  settings: AppSettings,
): { periodEnd: Date; deadline: Date } {
  // Manual path accepts any start day; only the scheduler is Monday-anchored.
  const periodEnd =
    input.periodEnd ?? defaultPeriodEnd(input.periodStart, settings.periodLengthDays);

  assertEndNotBeforeStart(input.periodStart, periodEnd);

  const deadline =
    input.deadline ??
    computeDeadline(input.periodStart, settings.defaultDeadlineDays, {
      workingDays: settings.workingDays,
      timezone: settings.defaultTimezone,
      deadlineTime: deadlineTimeFromSetting(settings.deadlineTime),
    });

  return { periodEnd, deadline };
}

export class PeriodAdminService {
  private readonly logger: AppLogger;
  private readonly clock: () => Date;

  constructor(
    private readonly repository: AdminRepository,
    logger: AppLogger,
    clock: () => Date = () => new Date(),
  ) {
    this.logger = logger;
    this.clock = clock;
  }

  private async getSettings(): Promise<AppSettings> {
    return appSettingsSchema.parse(await this.repository.getSettings());
  }

  // Server-precomputed canReopen/canArchive; hot path uses (periodState, periodStart desc).
  async listPeriodsByState(input: {
    bucket: PeriodListBucket;
    cursor?: PeriodListCursor;
    limit?: number;
  }): Promise<{
    periods: PeriodListItem[];
    nextCursor: PeriodListCursor | null;
  }> {
    const limit = Math.min(
      Math.max(input.limit ?? DEFAULT_PERIOD_LIST_LIMIT, 1),
      MAX_PERIOD_LIST_LIMIT,
    );
    const settings = await this.getSettings();
    const rows = await this.repository.listPeriodsByState({
      states: resolveBucketStates(input.bucket),
      ...(input.cursor && { cursor: input.cursor }),
      limit,
    });

    const now = Date.now();
    // A full page may have a successor; the last row is where it resumes.
    const last = rows.length === limit ? rows.at(-1) : undefined;
    return {
      periods: rows.map((row) => toPeriodListItem(row, settings, now)),
      nextCursor: last ? { periodStart: last.periodStart, id: last.id } : null,
    };
  }

  // Flips archived + periodState together; CAS fails closed on concurrent archive.
  async archivePeriod(periodId: string): Promise<{ success: true }> {
    await this.repository.archivePeriod(periodId);
    this.logger.info("archived period", { periodId });
    return { success: true };
  }

  // Escape hatch past PeriodCreatorScheduler. Defaults mirror the scheduler's
  // date math; periodState via initialPeriodState; reminders via post-create applicator.
  async createPeriodManual(
    rawInput: AdminCreatePeriodManualInput,
    options: { now?: Date } = {},
  ): Promise<AdminCreatePeriodManualResult> {
    const input = adminCreatePeriodManualSchema.parse(rawInput);
    const settings = await this.getSettings();
    const now = options.now ?? new Date();

    const { periodEnd, deadline } = resolveManualPeriodEnvelope(input, settings);

    await this.assertNoOverlap({ periodStart: input.periodStart, periodEnd });

    const period = {
      periodStart: input.periodStart,
      periodEnd,
      deadline,
      weekLabel: input.weekLabel ?? null,
      periodState: initialPeriodState(input.periodStart, now),
    };
    return this.insertManualPeriod(period, now);
  }

  private async assertNoOverlap(
    range: Parameters<AdminRepository["findOverlappingPeriod"]>[0],
  ): Promise<void> {
    const conflict = await this.repository.findOverlappingPeriod(range);
    if (conflict) {
      throw new AdminPeriodOverlapError(overlapMessage(conflict));
    }
  }

  private async insertManualPeriod(
    period: NewManualPeriod,
    now: Date,
  ): Promise<AdminCreatePeriodManualResult> {
    this.logger.info("creating period manually", {
      periodStart: period.periodStart.toISOString(),
      periodEnd: period.periodEnd.toISOString(),
      deadline: period.deadline.toISOString(),
      periodState: period.periodState,
    });

    // Forward now so the applicator drops already-elapsed reminders on backfill.
    const created = await this.repository.createPeriodManual(period, now);

    return adminCreatePeriodManualResultSchema.parse({
      periodId: created.id,
      periodStart: created.periodStart,
      periodEnd: created.periodEnd,
      deadline: created.deadline,
      periodState: created.periodState,
    });
  }

  // True PATCH: omit = leave; weekLabel null = clear. Diff stays in the return
  // so the router can emit period.manual-edit with the actual before/after.
  async updatePeriodManual(rawInput: AdminUpdatePeriodManualInput): Promise<{
    result: AdminUpdatePeriodManualResult;
    // Empty diff means no-op (router skips audit envelope).
    diff: PeriodPatchDiff;
  }> {
    const input = adminUpdatePeriodManualSchema.parse(rawInput);

    const existing = await this.requirePeriod(input.reportId);

    // data carries only keys whose value differs; equal writes are dropped.
    const { data, diff } = computePeriodPatch(existing, omitUndefinedProperties(input));

    if (Object.keys(data).length === 0) {
      // Unchanged row for cache echo; empty diff → router skips audit.
      return { result: toUpdateManualResult(existing), diff };
    }

    assertEnvelopeEditable(existing.periodState, data);
    await this.assertMovedRangeFree(input.reportId, existing, data);

    const updated = await this.writePeriodPatch(input.reportId, existing, data);

    return { result: toUpdateManualResult(updated), diff };
  }

  private async requirePeriod(reportId: string): Promise<ExistingPeriod> {
    const existing = await this.repository.readPeriodById(reportId);
    if (!existing) {
      throw new AdminPeriodNotFoundError(`Period ${reportId} not found.`);
    }
    return existing;
  }

  private async assertMovedRangeFree(
    reportId: string,
    existing: ExistingPeriod,
    data: PeriodPatchData,
  ): Promise<void> {
    if (data.periodStart === undefined && data.periodEnd === undefined) return;
    // Effective envelope (incoming where provided) so the gate matches the write.
    const periodStart = data.periodStart ?? existing.periodStart;
    const periodEnd = data.periodEnd ?? existing.periodEnd;
    assertEndNotBeforeStart(periodStart, periodEnd);
    await this.assertNoOverlap({ periodStart, periodEnd, excludeId: reportId });
  }

  private writePeriodPatch(
    reportId: string,
    existing: ExistingPeriod,
    data: PeriodPatchData,
  ): Promise<UpdatedPeriod> {
    this.logger.info("updating period manually", {
      periodId: reportId,
      changedFields: Object.keys(data),
    });

    return this.repository.updatePeriodManual({
      reportId,
      expectedPeriodState: existing.periodState,
      expectedEnvelope: existing,
      data,
    });
  }

  // next periodState is derived in the repository from the persisted lifecycle fields
  // (archived column lost scheduled/open/published distinction).
  async unarchivePeriod(
    periodId: string,
    options: { now?: Date } = {},
  ): Promise<{ success: true; periodState: PeriodState }> {
    const result = await this.repository.unarchivePeriod(periodId, options.now ?? this.clock());
    this.logger.info("unarchived period", { periodId });
    return { success: true, periodState: result.nextPeriodState };
  }

  // The repository owns the atomic lifecycle guard; blocked existing rows map
  // to FORBIDDEN and vanished rows map to NOT_FOUND via trpc.error-mapper.
  async deleteReport(reportId: string): Promise<{ success: true }> {
    await this.repository.deleteReport(reportId);
    this.logger.info("deleted report", { reportId });
    return { success: true };
  }
}
