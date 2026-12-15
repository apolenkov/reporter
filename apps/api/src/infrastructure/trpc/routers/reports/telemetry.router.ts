import type { TelemetrySummary } from "@weeklyreport/shared";

import type { TelemetryService } from "../../../../modules/telemetry/index.js";
import { mapDomainError } from "../../trpc/trpc.error-mapper.js";
import {
  leadershipProcedure,
  router,
  type TrpcQueryProcedure,
  type TrpcRouterOf,
} from "../../trpc/trpc.middleware.js";

interface TelemetryRouterDeps {
  // Required: a missing service must fail loud (resolver throws), never
  // fabricate a valid-looking zero payload. createAppRouter always wires it.
  telemetryService: TelemetryService;
}

// Lead is the KPI data subject, not a consumer — leadershipProcedure only.
// Redis cache (TelemetryCache) degrades to direct queries on outage.

interface TelemetryRouterRecordFields {
  summary: TrpcQueryProcedure<void, TelemetrySummary>;
}

export type TelemetryRouterRecord = {
  [TKey in keyof TelemetryRouterRecordFields]: TelemetryRouterRecordFields[TKey];
};

type TelemetryRouter = TrpcRouterOf<TelemetryRouterRecord>;

export function createTelemetryRouter(deps: TelemetryRouterDeps): TelemetryRouter {
  return router({
    summary: leadershipProcedure.query(async ({ ctx }) => {
      try {
        return await deps.telemetryService.getSummary(ctx.session);
      } catch (error) {
        throw mapDomainError(error);
      }
    }),
  });
}
