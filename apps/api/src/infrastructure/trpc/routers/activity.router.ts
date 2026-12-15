import type { ActivityLiveResponse } from "@weeklyreport/shared";

import type { ActivityService } from "../../../modules/activity/index.js";
import { withDomainErrorMapping } from "../trpc/trpc.error-mapper.js";
import {
  headProcedure,
  router,
  type TrpcQueryProcedure,
  type TrpcRouterOf,
} from "../trpc/trpc.middleware.js";

interface ActivityRouterDeps {
  readonly activityService: ActivityService;
}

interface ActivityRouterRecordFields {
  live: TrpcQueryProcedure<void, ActivityLiveResponse>;
}

export type ActivityRouterRecord = {
  [TKey in keyof ActivityRouterRecordFields]: ActivityRouterRecordFields[TKey];
};

type ActivityRouter = TrpcRouterOf<ActivityRouterRecord>;

export function createActivityRouter(deps: ActivityRouterDeps): ActivityRouter {
  return router({
    live: headProcedure.query(({ ctx }) =>
      withDomainErrorMapping(() => deps.activityService.getLiveActivity(ctx.session)),
    ),
  });
}
