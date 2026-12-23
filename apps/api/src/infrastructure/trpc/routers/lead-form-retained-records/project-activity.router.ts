import {
  projectActivityArchiveSchema,
  projectActivityCreateSchema,
  projectActivityLeadEdgeSchema,
  projectActivityUpdateSchema,
} from "@weeklyreport/shared";
import type { z } from "zod";

import type { ProjectActivityService } from "../../../../modules/project-activity/index.js";
import { withDomainErrorMapping } from "../../trpc/trpc.error-mapper.js";
import {
  adminProcedure,
  captureMutationAuditInputMiddleware,
  router,
  type TrpcMutationProcedure,
  type TrpcQueryProcedure,
  type TrpcRouterOf,
} from "../../trpc/trpc.middleware.js";

interface ProjectActivityRouterDeps {
  readonly projectActivityService: ProjectActivityService;
}

// Stage-less, group-scoped reporting units beside products — deliberately
// not under activity.* (that namespace is the live-status feed). Attachment
// and reference validation live in ProjectActivityService.

interface ProjectActivityRouterRecordFields {
  list: TrpcQueryProcedure<void, Awaited<ReturnType<ProjectActivityService["list"]>>>;
  create: TrpcMutationProcedure<
    z.input<typeof projectActivityCreateSchema>,
    Awaited<ReturnType<ProjectActivityService["create"]>>
  >;
  update: TrpcMutationProcedure<
    z.input<typeof projectActivityUpdateSchema>,
    Awaited<ReturnType<ProjectActivityService["update"]>>
  >;
  archive: TrpcMutationProcedure<
    z.input<typeof projectActivityArchiveSchema>,
    Awaited<ReturnType<ProjectActivityService["archive"]>>
  >;
  attachLead: TrpcMutationProcedure<
    z.input<typeof projectActivityLeadEdgeSchema>,
    { success: true }
  >;
  detachLead: TrpcMutationProcedure<
    z.input<typeof projectActivityLeadEdgeSchema>,
    { success: true }
  >;
}

export type ProjectActivityRouterRecord = {
  [TKey in keyof ProjectActivityRouterRecordFields]: ProjectActivityRouterRecordFields[TKey];
};

type ProjectActivityRouter = TrpcRouterOf<ProjectActivityRouterRecord>;

function activityWriteProcedures(deps: ProjectActivityRouterDeps) {
  return {
    create: adminProcedure
      .input(projectActivityCreateSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() => deps.projectActivityService.create(input)),
      ),

    update: adminProcedure
      .input(projectActivityUpdateSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() => deps.projectActivityService.update(input)),
      ),

    archive: adminProcedure
      .input(projectActivityArchiveSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(() => deps.projectActivityService.archive(input)),
      ),
  };
}

function leadEdgeProcedures(deps: ProjectActivityRouterDeps) {
  return {
    attachLead: adminProcedure
      .input(projectActivityLeadEdgeSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(async () => {
          await deps.projectActivityService.attachLead(input);
          return { success: true as const };
        }),
      ),

    detachLead: adminProcedure
      .input(projectActivityLeadEdgeSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input }) =>
        withDomainErrorMapping(async () => {
          await deps.projectActivityService.detachLead(input);
          return { success: true as const };
        }),
      ),
  };
}

export function createProjectActivityRouter(
  deps: ProjectActivityRouterDeps,
): ProjectActivityRouter {
  return router({
    list: adminProcedure.query(() =>
      withDomainErrorMapping(() => deps.projectActivityService.list()),
    ),
    ...activityWriteProcedures(deps),
    ...leadEdgeProcedures(deps),
  });
}
