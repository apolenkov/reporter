import type { ActivityService } from "../../../modules/activity/index.js";
import { withDomainErrorMapping } from "../trpc/trpc.error-mapper.js";
import { headProcedure, router } from "../trpc/trpc.middleware.js";

export interface ActivityRouterDeps {
  readonly activityService: ActivityService;
}

function createActivityRouterImpl(deps: ActivityRouterDeps) {
  return router({
    live: headProcedure.query(({ ctx }) =>
      withDomainErrorMapping(() => deps.activityService.getLiveActivity(ctx.session)),
    ),
  });
}
export function createActivityRouter(
  ...args: Parameters<typeof createActivityRouterImpl>
): ReturnType<typeof createActivityRouterImpl> {
  return createActivityRouterImpl(...args);
}
