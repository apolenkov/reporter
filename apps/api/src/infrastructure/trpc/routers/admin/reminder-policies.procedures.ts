import { reminderPolicySchema } from "@weeklyreport/shared";
import { z } from "zod";

import type { ReminderAdminService } from "../../../../modules/admin/index.js";
import { mapDomainError, withDomainErrorMapping } from "../../trpc/trpc.error-mapper.js";
import { adminProcedure, captureMutationAuditInputMiddleware } from "../../trpc/trpc.middleware.js";

export interface AdminReminderPoliciesDeps {
  readonly reminderAdminService: ReminderAdminService;
}

function buildListPolicies(deps: AdminReminderPoliciesDeps) {
  return adminProcedure.query(() =>
    withDomainErrorMapping(() => deps.reminderAdminService.listPolicies()),
  );
}

function buildSavePolicy(deps: AdminReminderPoliciesDeps) {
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

// Hard-delete when no derived rules; else flip active. Audit on success only.
function buildRemovePolicy(deps: AdminReminderPoliciesDeps) {
  return adminProcedure
    .input(z.object({ id: z.uuid() }))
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

function createAdminReminderPoliciesProceduresImpl(deps: AdminReminderPoliciesDeps) {
  return {
    listPolicies: buildListPolicies(deps),
    savePolicy: buildSavePolicy(deps),
    removePolicy: buildRemovePolicy(deps),
  };
}
export function createAdminReminderPoliciesProcedures(
  ...args: Parameters<typeof createAdminReminderPoliciesProceduresImpl>
): ReturnType<typeof createAdminReminderPoliciesProceduresImpl> {
  return createAdminReminderPoliciesProceduresImpl(...args);
}
