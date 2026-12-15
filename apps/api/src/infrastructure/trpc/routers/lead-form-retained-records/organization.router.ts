import type { OrganizationPublic } from "@weeklyreport/shared";

import type { OrganizationService } from "../../../../modules/organization/index.js";
import { withDomainErrorMapping } from "../../trpc/trpc.error-mapper.js";
import {
  publicProcedure,
  router,
  type TrpcQueryProcedure,
  type TrpcRouterOf,
} from "../../trpc/trpc.middleware.js";

interface OrganizationRouterDeps {
  readonly organizationService: OrganizationService;
}

// Public surface returns only shortName/fullName so future schema fields
// cannot leak to the anonymous landing page.

interface OrganizationRouterRecordFields {
  getPublic: TrpcQueryProcedure<void, OrganizationPublic>;
}

export type OrganizationRouterRecord = {
  [TKey in keyof OrganizationRouterRecordFields]: OrganizationRouterRecordFields[TKey];
};

type OrganizationRouter = TrpcRouterOf<OrganizationRouterRecord>;

export function createOrganizationRouter(deps: OrganizationRouterDeps): OrganizationRouter {
  return router({
    getPublic: publicProcedure.query(() =>
      withDomainErrorMapping(() => deps.organizationService.getPublic()),
    ),
  });
}
