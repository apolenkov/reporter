import { adminUserInputSchema } from "@weeklyreport/shared";
import { z } from "zod";

import type {
  SessionRevocationService,
  SnapshotAdminService,
} from "../../../../../modules/admin/index.js";
import { mapDomainError, withDomainErrorMapping } from "../../../trpc/trpc.error-mapper.js";
import {
  adminProcedure,
  captureMutationAuditInputMiddleware,
  type TrpcMutationProcedure,
  type TrpcProcedureRecord,
} from "../../../trpc/trpc.middleware.js";

export interface AdminUsersDeps {
  readonly snapshotAdminService: SnapshotAdminService;
  // Required: a deactivation without the revoked-set fast path silently leaves
  // in-flight JWTs valid until TTL. Wiring is enforced at the composition root.
  readonly sessionRevocationService: SessionRevocationService;
}

const userIdInputSchema = z.object({ userId: z.uuid() });
const userActivationInputSchema = z.object({
  userId: z.uuid(),
  expectedUpdatedAt: z.coerce.date().optional(),
});

interface AdminUsersProceduresFields {
  saveUser: TrpcMutationProcedure<
    z.input<typeof adminUserInputSchema>,
    Awaited<ReturnType<SnapshotAdminService["upsertUser"]>>
  >;
  deleteUser: TrpcMutationProcedure<
    z.input<typeof userIdInputSchema>,
    Awaited<ReturnType<SnapshotAdminService["removeUser"]>>
  >;
  deactivateUser: TrpcMutationProcedure<
    z.input<typeof userActivationInputSchema>,
    Awaited<ReturnType<SnapshotAdminService["deactivateUser"]>>
  >;
  activateUser: TrpcMutationProcedure<
    z.input<typeof userActivationInputSchema>,
    Awaited<ReturnType<SnapshotAdminService["activateUser"]>>
  >;
}

export type AdminUsersProcedures = TrpcProcedureRecord<AdminUsersProceduresFields>;

// Redis revoke so in-flight JWTs fail immediately (not only JWT TTL).
function deactivateUserProcedure(deps: AdminUsersDeps) {
  return adminProcedure
    .input(userActivationInputSchema)
    .use(captureMutationAuditInputMiddleware)
    .mutation(async ({ input, ctx }) => {
      try {
        const { expectedUpdatedAt } = input;
        const result = await (expectedUpdatedAt
          ? deps.snapshotAdminService.deactivateUser(
              input.userId,
              ctx.session.userId,
              expectedUpdatedAt,
            )
          : deps.snapshotAdminService.deactivateUser(input.userId, ctx.session.userId));
        await deps.sessionRevocationService.revokeSession(input.userId);
        return result;
      } catch (error) {
        throw mapDomainError(error);
      }
    });
}

// Clear Redis revoke so new logins are not blocked by a stale revoke set.
// A failed removal converges via the service's hourly reconcile sweep.
function activateUserProcedure(deps: AdminUsersDeps) {
  return adminProcedure
    .input(userActivationInputSchema)
    .use(captureMutationAuditInputMiddleware)
    .mutation(async ({ input }) => {
      try {
        const { expectedUpdatedAt } = input;
        const result = await (expectedUpdatedAt
          ? deps.snapshotAdminService.activateUser(input.userId, expectedUpdatedAt)
          : deps.snapshotAdminService.activateUser(input.userId));
        await deps.sessionRevocationService.restoreSession(input.userId);
        return result;
      } catch (error) {
        throw mapDomainError(error);
      }
    });
}

export function createAdminUsersProcedures(deps: AdminUsersDeps): AdminUsersProcedures {
  return {
    saveUser: adminProcedure
      .input(adminUserInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() =>
          deps.snapshotAdminService.upsertUser(input, ctx.session.userId),
        ),
      ),

    deleteUser: adminProcedure
      .input(userIdInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() =>
          deps.snapshotAdminService.removeUser(input.userId, ctx.session.userId),
        ),
      ),

    deactivateUser: deactivateUserProcedure(deps),
    activateUser: activateUserProcedure(deps),
  };
}
