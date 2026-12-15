import { TRPCError } from "@trpc/server";
import { searchQueryInputSchema } from "@weeklyreport/shared";

import { SearchAuthorizationError, type SearchService } from "../../../../modules/search/index.js";
import { mapDomainError } from "../../trpc/trpc.error-mapper.js";
import { protectedProcedure, router } from "../../trpc/trpc.middleware.js";

export interface SearchRouterDeps {
  searchService: SearchService;
}

// Service applies role/scope authorization via SearchAuthorizationError →
// FORBIDDEN; protectedProcedure is enough because the service is the authz gate.

function createSearchRouterImpl(deps: SearchRouterDeps) {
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
export function createSearchRouter(
  ...args: Parameters<typeof createSearchRouterImpl>
): ReturnType<typeof createSearchRouterImpl> {
  return createSearchRouterImpl(...args);
}
