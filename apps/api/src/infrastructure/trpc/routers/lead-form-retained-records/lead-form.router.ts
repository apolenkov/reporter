import { TRPCError } from "@trpc/server";
import {
  fillFromInputSchema as fillInput,
  itemOutcomeResultSchema as outcomeSchema,
  leadOpenWorkHistoryInputSchema as openWorkInput,
  leadOpenWorkHistoryOutputSchema as openWorkOutput,
  leadStatusOverviewInputSchema as statusInput,
  leadStatusOverviewOutputSchema as statusOutput,
  MAX_REOPEN_REASON_LENGTH,
  promotePlanInputSchema as promoteInput,
  reportAssistantOutcomeSchema as assistantOutcome,
  reportAssistantRequestSchema as assistantRequest,
  resolvePlanInputSchema as resolveInput,
  restorePlanInputSchema as restoreInput,
  type Role,
  type UserSession,
} from "@weeklyreport/shared";
import { assertRole } from "@weeklyreport/shared/trpc";
import { z } from "zod";

import { groupScopeFilter } from "../../../../lib/dev-auth-fence/group-scope.js";
import type { AppLogger } from "../../../../lib/logger/logger.js";
import type { SnapshotAdminService } from "../../../../modules/admin/index.js";
import {
  LeadFormAccessError,
  LeadFormDomainError,
  type LeadFormService,
} from "../../../../modules/report-sections/index.js";
import type { ReportAssistantService } from "../../../../modules/search/index.js";
import { mapDomainError, withDomainErrorMapping } from "../../trpc/trpc.error-mapper.js";
import {
  captureMutationAuditInputMiddleware,
  headProcedure,
  leadProcedure,
  protectedProcedure,
  router,
  type TrpcMutationProcedure,
  type TrpcProcedureRecord,
  type TrpcQueryProcedure,
  type TrpcRouterOf,
} from "../../trpc/trpc.middleware.js";
import {
  type RetainedIncompleteRecordsProcedure,
  retainedIncompleteRecordsProcedure,
  type RetainedRecordsRouterDeps,
} from "../lead-form-retained-records.procedure.js";

interface LeadFormRouterDeps extends RetainedRecordsRouterDeps {
  snapshotAdminService: SnapshotAdminService;
  leadFormService: LeadFormService;
  reportAssistantService: ReportAssistantService;
}

const reportIdInput = z.object({ reportId: z.uuid() });
const byPeriodInput = z.object({ reportId: z.uuid(), authorId: z.uuid().optional() });
const sectionIdInput = z.object({ reportSectionId: z.uuid() });
const reopenInput = z.object({
  reportSectionId: z.uuid(),
  reason: z.string().max(MAX_REOPEN_REASON_LENGTH).optional(),
});

type Q<TInput, TOutput> = TrpcQueryProcedure<TInput, TOutput>;
type M<TInput, TOutput> = TrpcMutationProcedure<TInput, TOutput>;
type LeadFormResult<TKey extends keyof LeadFormService> = LeadFormService[TKey] extends (
  ...args: never[]
) => infer TResult
  ? Awaited<TResult>
  : never;

export type LeadFormRouterRecord = TrpcProcedureRecord<{
  assistant: M<z.input<typeof assistantRequest>, z.output<typeof assistantOutcome>>;
  viewSettings: Q<void, { unifiedActivityView: boolean }>;
  byPeriod: Q<z.input<typeof byPeriodInput>, LeadFormResult<"getByPeriod">>;
  statusOverview: Q<z.input<typeof statusInput>, z.output<typeof statusOutput>>;
  openWork: Q<z.input<typeof openWorkInput>, z.output<typeof openWorkOutput>>;
  resolvePlan: M<z.input<typeof resolveInput>, z.output<typeof outcomeSchema>>;
  restorePlan: M<z.input<typeof restoreInput>, z.output<typeof outcomeSchema>>;
  promotePlan: M<z.input<typeof promoteInput>, z.output<typeof outcomeSchema>>;
  fillFrom: M<z.input<typeof fillInput>, LeadFormResult<"fillFrom">>;
  revoke: M<z.input<typeof sectionIdInput>, LeadFormResult<"revokeSubmission">>;
  revokeAllSubmitted: M<z.input<typeof reportIdInput>, LeadFormResult<"revokeAllSubmitted">>;
  requestReopen: M<z.input<typeof reopenInput>, LeadFormResult<"requestReopen">>;
  crossAuthors: Q<z.input<typeof reportIdInput>, LeadFormResult<"getCrossAuthors">>;
  crossAuthorContent: Q<z.input<typeof reportIdInput>, LeadFormResult<"getCrossAuthorContent">>;
  retainedIncompleteRecords: RetainedIncompleteRecordsProcedure;
}>;

type LeadFormRouter = TrpcRouterOf<LeadFormRouterRecord>;

// AppSettings slice for classic vs unified lead-form view (all auth roles).
function viewSettingsProcedure(deps: LeadFormRouterDeps) {
  return protectedProcedure.query(() =>
    withDomainErrorMapping(async () => {
      const settings = await deps.snapshotAdminService.getSettings();
      return { unifiedActivityView: settings.unifiedActivityView };
    }),
  );
}

function describeError(error: unknown): { name: string; message: string } {
  return error instanceof Error
    ? { name: error.name, message: error.message }
    : { name: typeof error, message: String(error) };
}

function byPeriodLogFields(session: UserSession, input: z.output<typeof byPeriodInput>) {
  return {
    phase: "lead-form.load",
    procedure: "leadForm.byPeriod",
    userId: session.userId,
    role: session.role,
    reportId: input.reportId,
    requestedAuthorId: input.authorId ?? null,
  };
}

// Expected refusals log at warn: a missing target (LeadFormDomainError,
// NOT_FOUND) and a foreign-author scope denial (LeadFormAccessError,
// FORBIDDEN). Anything else is an operational fault (error).
function logByPeriodFailure(
  { logger, session }: { logger: AppLogger; session: UserSession },
  input: z.output<typeof byPeriodInput>,
  error: unknown,
): void {
  const isExpectedRefusal =
    error instanceof LeadFormDomainError || error instanceof LeadFormAccessError;
  const logFailure = isExpectedRefusal ? logger.warn.bind(logger) : logger.error.bind(logger);
  const fields = byPeriodLogFields(session, input);
  logFailure("lead form load failed", { ...fields, error: describeError(error) });
}

function byPeriodProcedure(deps: LeadFormRouterDeps) {
  return protectedProcedure.input(byPeriodInput).query(async ({ input, ctx }) => {
    try {
      const form = await deps.leadFormService.getByPeriod(input.reportId, ctx.session.userId, {
        role: ctx.session.role,
        requestedAuthorId: input.authorId,
      });
      ctx.logger.info("lead form load succeeded", {
        ...byPeriodLogFields(ctx.session, input),
        resolvedAuthorId: form.section.authorId,
        readOnly: form.readOnly,
      });
      return form;
    } catch (error) {
      logByPeriodFailure(ctx, input, error);
      throw mapDomainError(error);
    }
  });
}

function statusOverviewProcedure(deps: LeadFormRouterDeps) {
  return protectedProcedure
    .input(statusInput)
    .output(statusOutput)
    .query(({ input, ctx }) =>
      withDomainErrorMapping(() =>
        deps.leadFormService.getStatusOverview(input.reportId, ctx.session.userId, {
          role: ctx.session.role,
          requestedAuthorId: input.authorId,
        }),
      ),
    );
}

function openWorkProcedure(deps: LeadFormRouterDeps) {
  return leadProcedure
    .input(openWorkInput)
    .output(openWorkOutput)
    .query(({ input, ctx }) =>
      withDomainErrorMapping(() => deps.leadFormService.getOpenWork(input, ctx.session.userId)),
    );
}

function resolvePlanProcedure(deps: LeadFormRouterDeps) {
  return leadProcedure
    .input(resolveInput)
    .output(outcomeSchema)
    .use(captureMutationAuditInputMiddleware)
    .mutation(({ input, ctx }) =>
      withDomainErrorMapping(() => deps.leadFormService.resolvePlan(input, ctx.session.userId)),
    );
}

function restorePlanProcedure(deps: LeadFormRouterDeps) {
  return leadProcedure
    .input(restoreInput)
    .output(outcomeSchema)
    .use(captureMutationAuditInputMiddleware)
    .mutation(({ input, ctx }) =>
      withDomainErrorMapping(() => deps.leadFormService.restorePlan(input, ctx.session.userId)),
    );
}

function promotePlanProcedure(deps: LeadFormRouterDeps) {
  return leadProcedure
    .input(promoteInput)
    .output(outcomeSchema)
    .use(captureMutationAuditInputMiddleware)
    .mutation(({ input, ctx }) =>
      withDomainErrorMapping(() => deps.leadFormService.promotePlan(input, ctx.session.userId)),
    );
}

function fillFromProcedure(deps: LeadFormRouterDeps) {
  return protectedProcedure
    .input(fillInput)
    .use(captureMutationAuditInputMiddleware)
    .mutation(({ input, ctx }) =>
      withDomainErrorMapping(() => {
        const allowed = ["lead", "head", "admin"] satisfies Role[];
        try {
          assertRole(ctx.session, allowed);
        } catch (error) {
          if (error instanceof TRPCError && error.code === "FORBIDDEN") {
            ctx.auditLogger.roleDenied({
              userId: ctx.session.userId,
              role: ctx.session.role,
              attemptedRole: allowed,
              ip: ctx.ip,
            });
          }
          throw error;
        }
        return deps.leadFormService.fillFrom(input.targetSectionId, input.sourceSectionId, {
          userId: ctx.session.userId,
          expectedVersion: input.version,
          deletions: input.deletedIncompleteRecords,
        });
      }),
    );
}

// Object-level authz — a head may only revoke a section authored in its own
// group (admin scope is {}). Mirrors the respondReopenRequest scoped re-load.
function revokeProcedure(deps: LeadFormRouterDeps) {
  return headProcedure
    .input(sectionIdInput)
    .use(captureMutationAuditInputMiddleware)
    .mutation(({ input, ctx }) =>
      withDomainErrorMapping(() =>
        deps.leadFormService.revokeSubmission(
          input.reportSectionId,
          ctx.session.userId,
          groupScopeFilter(ctx.session, "reportSection"),
        ),
      ),
    );
}

// Bulk revoke is bounded to the head's own group inside a multi-group report
// (admin scope is {} → global).
function revokeAllSubmittedProcedure(deps: LeadFormRouterDeps) {
  return headProcedure
    .input(reportIdInput)
    .use(captureMutationAuditInputMiddleware)
    .mutation(({ input, ctx }) =>
      withDomainErrorMapping(() =>
        deps.leadFormService.revokeAllSubmitted(
          input.reportId,
          ctx.session.userId,
          groupScopeFilter(ctx.session, "reportSection"),
        ),
      ),
    );
}

function requestReopenProcedure(deps: LeadFormRouterDeps) {
  return protectedProcedure
    .input(reopenInput)
    .use(captureMutationAuditInputMiddleware)
    .mutation(({ input, ctx }) =>
      withDomainErrorMapping(() =>
        deps.leadFormService.requestReopen(input.reportSectionId, ctx.session.userId, input.reason),
      ),
    );
}

function crossAuthorsProcedure(deps: LeadFormRouterDeps) {
  return protectedProcedure
    .input(reportIdInput)
    .query(({ input, ctx }) =>
      withDomainErrorMapping(() =>
        deps.leadFormService.getCrossAuthors(input.reportId, ctx.session.userId, ctx.session.role),
      ),
    );
}

// The lead form's "Everyone" visibility lens. Full foreign content, gated by
// report access AND product co-ownership for ALL callers (no head/admin
// bypass); the role is intentionally NOT passed.
function crossAuthorContentProcedure(deps: LeadFormRouterDeps) {
  return protectedProcedure
    .input(reportIdInput)
    .query(({ input, ctx }) =>
      withDomainErrorMapping(() =>
        deps.leadFormService.getCrossAuthorContent(input.reportId, ctx.session.userId),
      ),
    );
}

function assistantProcedure(deps: LeadFormRouterDeps) {
  return leadProcedure
    .input(assistantRequest)
    .use(captureMutationAuditInputMiddleware)
    .output(assistantOutcome)
    .mutation(({ input, ctx }) =>
      withDomainErrorMapping(() => deps.reportAssistantService.answer(input, ctx.session.userId)),
    );
}

export function createLeadFormRouter(deps: LeadFormRouterDeps): LeadFormRouter {
  return router({
    assistant: assistantProcedure(deps),
    viewSettings: viewSettingsProcedure(deps),
    byPeriod: byPeriodProcedure(deps),
    statusOverview: statusOverviewProcedure(deps),
    openWork: openWorkProcedure(deps),
    resolvePlan: resolvePlanProcedure(deps),
    restorePlan: restorePlanProcedure(deps),
    promotePlan: promotePlanProcedure(deps),
    fillFrom: fillFromProcedure(deps),
    revoke: revokeProcedure(deps),
    revokeAllSubmitted: revokeAllSubmittedProcedure(deps),
    requestReopen: requestReopenProcedure(deps),
    crossAuthors: crossAuthorsProcedure(deps),
    crossAuthorContent: crossAuthorContentProcedure(deps),
    retainedIncompleteRecords: retainedIncompleteRecordsProcedure(deps),
  });
}
