import { reminderPolicySchema } from "@weeklyreport/shared";
import { z } from "zod";

import type { ReminderAdminService } from "../../../../modules/admin/index.js";
import { mapDomainError, withDomainErrorMapping } from "../../trpc/trpc.error-mapper.js";
import {
  adminProcedure,
  captureMutationAuditInputMiddleware,
  type TrpcMutationProcedure,
  type TrpcProcedureRecord,
  type TrpcQueryProcedure,
} from "../../trpc/trpc.middleware.js";

export interface AdminReminderPoliciesDeps {
  readonly reminderAdminService: ReminderAdminService;
}

const removePolicyInputSchema = z.object({ id: z.uuid() });

interface AdminReminderPoliciesProceduresFields {
  listPolicies: TrpcQueryProcedure<void, Awaited<ReturnType<ReminderAdminService["listPolicies"]>>>;
  savePolicy: TrpcMutationProcedure<
    z.input<typeof reminderPolicySchema>,
    Awaited<ReturnType<ReminderAdminService["savePolicy"]>>["policy"]
  >;
  removePolicy: TrpcMutationProcedure<
    z.input<typeof removePolicyInputSchema>,
    Awaited<ReturnType<ReminderAdminService["removePolicy"]>>
  >;
}

export type AdminReminderPoliciesProcedures =
  TrpcProcedureRecord<AdminReminderPoliciesProceduresFields>;

function savePolicyProcedure(deps: AdminReminderPoliciesDeps) {
  return adminProcedure
    .input(reminderPolicySchema)
    .use(captureMutationAuditInputMiddleware)
    .mutation(async ({ ctx, input }) => {
      try {
        const { policy, created } = await deps.reminderAdminService.savePolicy(input);
        ctx.auditLogger.policySave({
          userId: ctx.session.userId,
          role: ctx.session.role,
          ip: ctx.ip,
          policyId: policy.id,
          kind: policy.kind,
          action: created ? "create" : "update",
        });
        return policy;
      } catch (error) {
        throw mapDomainError(error);
      }
    });
}

function removePolicyProcedure(deps: AdminReminderPoliciesDeps) {
  return adminProcedure
    .input(removePolicyInputSchema)
    .use(captureMutationAuditInputMiddleware)
    .mutation(async ({ ctx, input }) => {
      try {
        const result = await deps.reminderAdminService.removePolicy(input.id);
        ctx.auditLogger.policyRemove({
          userId: ctx.session.userId,
          role: ctx.session.role,
          ip: ctx.ip,
          policyId: input.id,
        });
        return result;
      } catch (error) {
        throw mapDomainError(error);
      }
    });
}

export function createAdminReminderPoliciesProcedures(
  deps: AdminReminderPoliciesDeps,
): AdminReminderPoliciesProcedures {
  return {
    listPolicies: adminProcedure.query(() =>
      withDomainErrorMapping(() => deps.reminderAdminService.listPolicies()),
    ),
    savePolicy: savePolicyProcedure(deps),
    removePolicy: removePolicyProcedure(deps),
  };
}
