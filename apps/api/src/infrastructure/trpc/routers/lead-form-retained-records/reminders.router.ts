import { TRPCError } from "@trpc/server";
import { paginationInputSchema, reminderDispatchResultSchema } from "@weeklyreport/shared";
import { z } from "zod";

import type { RemindersService } from "../../../../modules/reminders/index.js";
import type { WeeklyReportService } from "../../../../modules/weekly-report/index.js";
import { mapDomainError } from "../../trpc/trpc.error-mapper.js";
import {
  captureMutationAuditInputMiddleware,
  headProcedure,
  router,
  type TrpcMutationProcedure,
  type TrpcQueryProcedure,
  type TrpcRouterOf,
} from "../../trpc/trpc.middleware.js";

const DEFAULT_EXECUTION_LIST_LIMIT = 20;

interface RemindersRouterDeps {
  remindersService: RemindersService;
  weeklyReportService: Pick<WeeklyReportService, "getCurrentEditableId">;
}

const listExecutionsInputSchema = z
  .object({ ruleId: z.uuid() })
  .extend(paginationInputSchema.unwrap().partial().shape);
const dispatchPendingInputSchema = z.object({
  reportId: z.uuid(),
  ruleId: z.uuid(),
  leadId: z.uuid().optional(),
});

interface RemindersRouterRecordFields {
  listExecutions: TrpcQueryProcedure<
    z.input<typeof listExecutionsInputSchema>,
    Awaited<ReturnType<RemindersService["listExecutions"]>>
  >;
  dispatchPending: TrpcMutationProcedure<
    z.input<typeof dispatchPendingInputSchema>,
    z.output<typeof reminderDispatchResultSchema>
  >;
}

export type RemindersRouterRecord = {
  [TKey in keyof RemindersRouterRecordFields]: RemindersRouterRecordFields[TKey];
};

type RemindersRouter = TrpcRouterOf<RemindersRouterRecord>;

function createListExecutionsProcedure(deps: RemindersRouterDeps) {
  return headProcedure.input(listExecutionsInputSchema).query(async ({ input, ctx }) => {
    try {
      const { ruleId, cursor, limit } = input;
      const pagination =
        cursor || limit ? { cursor, limit: limit ?? DEFAULT_EXECUTION_LIST_LIMIT } : undefined;

      // Non-admins see only their group's recipient rows. The allowlist
      // is resolved here and applied inside the service BEFORE pagination
      // so out-of-scope rows cannot consume page size or drive nextCursor.
      const recipientAllowlist =
        await deps.remindersService.scope.resolveExecutionsRecipientAllowlist(ctx.session, ruleId);

      return await deps.remindersService.listExecutions(ruleId, pagination, recipientAllowlist);
    } catch (error) {
      throw mapDomainError(error);
    }
  });
}

// Client never sees lead emails; optional leadId scopes to one author.
function createDispatchPendingProcedure(deps: RemindersRouterDeps) {
  return headProcedure
    .input(dispatchPendingInputSchema)
    .use(captureMutationAuditInputMiddleware)
    .output(reminderDispatchResultSchema)
    .mutation(async ({ input, ctx }) => {
      try {
        const currentEditableReportId = await deps.weeklyReportService.getCurrentEditableId(
          ctx.session,
        );
        if (currentEditableReportId !== input.reportId) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "report-not-active",
          });
        }
        return await deps.remindersService.scope.dispatchPendingReminders(ctx.session, {
          reportId: input.reportId,
          ruleId: input.ruleId,
          leadId: input.leadId,
        });
      } catch (error) {
        throw mapDomainError(error);
      }
    });
}

export function createRemindersRouter(deps: RemindersRouterDeps): RemindersRouter {
  return router({
    listExecutions: createListExecutionsProcedure(deps),
    dispatchPending: createDispatchPendingProcedure(deps),
  });
}
