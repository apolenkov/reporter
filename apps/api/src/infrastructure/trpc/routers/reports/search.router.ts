import { TRPCError } from "@trpc/server";
import { searchQueryInputSchema, type SearchQueryOutput } from "@weeklyreport/shared";
import type { z } from "zod";

import { SearchAuthorizationError, type SearchService } from "../../../../modules/search/index.js";
import { mapDomainError } from "../../trpc/trpc.error-mapper.js";
import {
  protectedProcedure,
  router,
  type TrpcQueryProcedure,
  type TrpcRouterOf,
} from "../../trpc/trpc.middleware.js";

interface SearchRouterDeps {
  searchService: SearchService;
}

// Service applies role/scope authorization via SearchAuthorizationError →
// FORBIDDEN; protectedProcedure is enough because the service is the authz gate.

interface SearchRouterRecordFields {
  query: TrpcQueryProcedure<z.input<typeof searchQueryInputSchema>, SearchQueryOutput>;
}

export type SearchRouterRecord = {
  [TKey in keyof SearchRouterRecordFields]: SearchRouterRecordFields[TKey];
};

type SearchRouter = TrpcRouterOf<SearchRouterRecord>;

export function createSearchRouter(deps: SearchRouterDeps): SearchRouter {
  return router({
    query: protectedProcedure.input(searchQueryInputSchema).query(async ({ input, ctx }) => {
      try {
        return await deps.searchService.query(input, ctx.session);
      } catch (error) {
        if (error instanceof SearchAuthorizationError) {
          ctx.auditLogger.scopeDenied({
            userId: ctx.session.userId,
            role: ctx.session.role,
            ip: ctx.ip,
            attemptedScope: "search",
            resourceId: "search.query",
          });
          throw new TRPCError({
            code: "FORBIDDEN",
            message: error.message,
            cause: error,
          });
        }
        throw mapDomainError(error);
      }
    }),
  });
}
