import {
  adminCreatePeriodManualSchema,
  adminUpdatePeriodManualSchema,
  omitUndefinedProperties,
  periodListBucketSchema,
} from "@weeklyreport/shared";
import { z } from "zod";

import type {
  PeriodAdminService,
  ReopenRequestAdminService,
} from "../../../../modules/admin/index.js";
import {
  type AutoCarryOver,
  runAutoCarryOverWithRetry,
} from "../../../../modules/carry-over/index.js";
import { withDomainErrorMapping } from "../../trpc/trpc.error-mapper.js";
import {
  adminProcedure,
  captureMutationAuditInputMiddleware,
  type TrpcMutationProcedure,
  type TrpcProcedureRecord,
  type TrpcQueryProcedure,
} from "../../trpc/trpc.middleware.js";
import {
  createReopenRequestsProcedures,
  type ReopenRequestsProcedures,
} from "./reopen-requests/reopen-requests.procedures.js";

const MAX_PERIOD_LIST_LIMIT = 200;
// A keyset cursor names a real row. Accept a Date (superjson transport) or a
// date string, but never let coercion turn null/invalid input into epoch (C0455).
const periodListCursorSchema = z
  .object({
    periodStart: z.union([z.date(), z.string()]).pipe(z.coerce.date()),
    id: z.uuid(),
  })
  .readonly();

export interface AdminPeriodsDeps {
  readonly periodAdminService: PeriodAdminService;
  readonly reopenRequestAdminService: ReopenRequestAdminService;
  // Best-effort carry-over for open-born manual periods; scheduled ones carry
  // at flip. Optional for `{}` fixtures; main.ts always provides it.
  readonly autoCarryOver?: AutoCarryOver;
}

type PeriodPatchDiff = Awaited<ReturnType<PeriodAdminService["updatePeriodManual"]>>["diff"];

// Date → ISO for audit payload (aggregators serialize to JSON).
function buildPeriodEditChanges(diff: PeriodPatchDiff) {
  const toIso = (range: { from: Date; to: Date }) => ({
    from: range.from.toISOString(),
    to: range.to.toISOString(),
  });
  // Three-state deadline: `to: null` records an explicit clear.
  const toIsoOrNull = (value: Date | null) => (value === null ? null : value.toISOString());
  return {
    ...(diff.periodStart ? { periodStart: toIso(diff.periodStart) } : {}),
    ...(diff.periodEnd ? { periodEnd: toIso(diff.periodEnd) } : {}),
    ...(diff.deadline
      ? {
          deadline: {
            from: toIsoOrNull(diff.deadline.from),
            to: toIsoOrNull(diff.deadline.to),
          },
        }
      : {}),
    ...(diff.weekLabel ? { weekLabel: diff.weekLabel } : {}),
  };
}

const listPeriodsByStateInputSchema = z.object({
  bucket: periodListBucketSchema,
  cursor: periodListCursorSchema.optional(),
  limit: z.number().int().min(1).max(MAX_PERIOD_LIST_LIMIT).optional(),
});
const periodIdInputSchema = z.object({ periodId: z.uuid() });
const reportIdInputSchema = z.object({ reportId: z.uuid() });

interface AdminPeriodsProceduresFields {
  listPeriodsByState: TrpcQueryProcedure<
    z.input<typeof listPeriodsByStateInputSchema>,
    Awaited<ReturnType<PeriodAdminService["listPeriodsByState"]>>
  >;
  archivePeriod: TrpcMutationProcedure<
    z.input<typeof periodIdInputSchema>,
    Awaited<ReturnType<PeriodAdminService["archivePeriod"]>>
  >;
  unarchivePeriod: TrpcMutationProcedure<
    z.input<typeof periodIdInputSchema>,
    Awaited<ReturnType<PeriodAdminService["unarchivePeriod"]>>
  >;
  deleteReport: TrpcMutationProcedure<
    z.input<typeof reportIdInputSchema>,
    Awaited<ReturnType<PeriodAdminService["deleteReport"]>>
  >;
  createPeriodManual: TrpcMutationProcedure<
    z.input<typeof adminCreatePeriodManualSchema>,
    Awaited<ReturnType<PeriodAdminService["createPeriodManual"]>>
  >;
  updatePeriodManual: TrpcMutationProcedure<
    z.input<typeof adminUpdatePeriodManualSchema>,
    Awaited<ReturnType<PeriodAdminService["updatePeriodManual"]>>["result"]
  >;
}

export type AdminPeriodsProcedures = TrpcProcedureRecord<AdminPeriodsProceduresFields> &
  ReopenRequestsProcedures;

// Escape hatch past the daily cron; audit stays on the router so SIEM gets
// real-user attribution (vs system+cron auto-create).
// Escape hatch past the daily cron; audit stays on the router so SIEM gets
// real-user attribution (vs system+cron auto-create).
function createPeriodManualProcedure(deps: AdminPeriodsDeps) {
  return adminProcedure
    .input(adminCreatePeriodManualSchema)
    .use(captureMutationAuditInputMiddleware)
    .mutation(({ ctx, input }) =>
      withDomainErrorMapping(async () => {
        const result = await deps.periodAdminService.createPeriodManual(input);
        ctx.auditLogger.periodManualCreate({
          userId: ctx.session.userId,
          role: ctx.session.role,
          ip: ctx.ip,
          periodId: result.periodId,
          periodStart: result.periodStart.toISOString(),
          periodEnd: result.periodEnd.toISOString(),
          deadline: result.deadline.toISOString(),
          from: null,
          to: result.periodState,
        });
        // Only an open-born period carries now; a future-dated one is
        // minted `scheduled` and the scheduler carries it at flip time.
        if (result.periodState === "open" && deps.autoCarryOver) {
          await runAutoCarryOverWithRetry(deps.autoCarryOver, result.periodId);
        }
        return result;
      }),
    );
}

// Audit only on non-empty diff so no-op PATCHes stay out of SIEM.
function updatePeriodManualProcedure(deps: AdminPeriodsDeps) {
  return adminProcedure
    .input(adminUpdatePeriodManualSchema)
    .use(captureMutationAuditInputMiddleware)
    .mutation(({ ctx, input }) =>
      withDomainErrorMapping(async () => {
        const { result, diff } = await deps.periodAdminService.updatePeriodManual(input);
        if (Object.keys(diff).length > 0) {
          ctx.auditLogger.periodManualEdit({
            userId: ctx.session.userId,
            role: ctx.session.role,
            ip: ctx.ip,
            periodId: result.periodId,
            changes: buildPeriodEditChanges(diff),
          });
        }
        return result;
      }),
    );
}

function createManualPeriodProcedures(deps: AdminPeriodsDeps) {
  return {
    createPeriodManual: createPeriodManualProcedure(deps),
    updatePeriodManual: updatePeriodManualProcedure(deps),
  };
}

function createPeriodArchiveProcedures(deps: AdminPeriodsDeps) {
  return {
    // Atomic archived=true + periodState=archived (dual-state invariant).
    archivePeriod: adminProcedure
      .input(periodIdInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() => deps.periodAdminService.archivePeriod(input.periodId)),
      ),
    // Derive next periodState from companion (status, periodStatus) fields — the
    // column lost the pre-archive distinction when overwritten with archived.
    unarchivePeriod: adminProcedure
      .input(periodIdInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() => deps.periodAdminService.unarchivePeriod(input.periodId)),
      ),
  };
}

function createPeriodLifecycleProcedures(deps: AdminPeriodsDeps) {
  return {
    // Server-precomputed canReopen/canArchive so the UI needs no policy rules.
    listPeriodsByState: adminProcedure
      .input(listPeriodsByStateInputSchema)
      .query(({ input }) =>
        withDomainErrorMapping(() =>
          deps.periodAdminService.listPeriodsByState(omitUndefinedProperties(input)),
        ),
      ),
    ...createPeriodArchiveProcedures(deps),
    // Guard: published periods cannot be deleted.
    deleteReport: adminProcedure
      .input(reportIdInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() => deps.periodAdminService.deleteReport(input.reportId)),
      ),
  };
}

export function createAdminPeriodsProcedures(deps: AdminPeriodsDeps): AdminPeriodsProcedures {
  return {
    ...createPeriodLifecycleProcedures(deps),
    ...createManualPeriodProcedures(deps),
    ...createReopenRequestsProcedures(deps),
  };
}
