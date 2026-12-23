import {
  appSettingsUpdateSchema,
  omitUndefinedProperties,
  type Organization,
  organizationUpdateSchema,
} from "@weeklyreport/shared";
import type { z } from "zod";

import type { SnapshotAdminService } from "../../../../../modules/admin/index.js";
import type { OrganizationService } from "../../../../../modules/organization/index.js";
import { clearOrgCache } from "../../../trpc/trpc.context.js";
import { mapDomainError, withDomainErrorMapping } from "../../../trpc/trpc.error-mapper.js";
import {
  adminProcedure,
  captureMutationAuditInputMiddleware,
  type TrpcMutationProcedure,
  type TrpcProcedureRecord,
  type TrpcQueryProcedure,
} from "../../../trpc/trpc.middleware.js";

export interface AdminSettingsDeps {
  readonly snapshotAdminService: SnapshotAdminService;
  readonly organizationService: OrganizationService;
}

interface AdminSettingsProceduresFields {
  snapshot: TrpcQueryProcedure<void, Awaited<ReturnType<SnapshotAdminService["getSnapshot"]>>>;
  getSettings: TrpcQueryProcedure<void, Awaited<ReturnType<SnapshotAdminService["getSettings"]>>>;
  updateSettings: TrpcMutationProcedure<
    z.input<typeof appSettingsUpdateSchema>,
    Awaited<ReturnType<SnapshotAdminService["updateSettings"]>>
  >;
  getOrganization: TrpcQueryProcedure<
    void,
    Awaited<ReturnType<OrganizationService["getOrganization"]>>
  >;
  updateOrganization: TrpcMutationProcedure<z.input<typeof organizationUpdateSchema>, Organization>;
}

export type AdminSettingsProcedures = TrpcProcedureRecord<AdminSettingsProceduresFields>;

// Audit uses the identities captured by the atomic repository write.
function updateOrganizationProcedure(deps: AdminSettingsDeps) {
  return adminProcedure
    .input(organizationUpdateSchema)
    .use(captureMutationAuditInputMiddleware)
    .mutation(async ({ ctx, input }) => {
      try {
        const { previous, next } = await deps.organizationService.updateOrganization(input);
        clearOrgCache();
        ctx.auditLogger.organizationUpdate({
          userId: ctx.session.userId,
          role: ctx.session.role,
          ip: ctx.ip,
          previousShortName: previous.shortName,
          previousFullName: previous.fullName,
          nextShortName: next.shortName,
          nextFullName: next.fullName,
        });
        return next;
      } catch (error) {
        throw mapDomainError(error);
      }
    });
}

export function createAdminSettingsProcedures(deps: AdminSettingsDeps): AdminSettingsProcedures {
  return {
    snapshot: adminProcedure.query(() =>
      withDomainErrorMapping(() => deps.snapshotAdminService.getSnapshot()),
    ),
    getSettings: adminProcedure.query(() =>
      withDomainErrorMapping(() => deps.snapshotAdminService.getSettings()),
    ),
    updateSettings: adminProcedure
      .input(appSettingsUpdateSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() =>
          deps.snapshotAdminService.updateSettings(omitUndefinedProperties(input)),
        ),
      ),
    getOrganization: adminProcedure.query(() =>
      withDomainErrorMapping(() => deps.organizationService.getOrganization()),
    ),
    updateOrganization: updateOrganizationProcedure(deps),
  };
}
