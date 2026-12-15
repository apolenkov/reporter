import {
  leadVelocityInputSchema,
  type LeadVelocityOutput,
  periodComparisonInputSchema,
  type PeriodComparisonOutput,
  trafficLightHistoryInputSchema,
  type TrafficLightHistoryOutput,
} from "@weeklyreport/shared";
import type { z } from "zod";

import type { AnalyticsService } from "../../../modules/analytics/index.js";
import { withDomainErrorMapping } from "../trpc/trpc.error-mapper.js";
import {
  anyRoleProcedure,
  router,
  type TrpcQueryProcedure,
  type TrpcRouterOf,
} from "../trpc/trpc.middleware.js";

interface AnalyticsRouterDeps {
  readonly analyticsService: AnalyticsService;
}

// anyRoleProcedure: all roles consume trends; repository published-only floor
// keeps viewers on published-period rows.

interface AnalyticsRouterRecordFields {
  trafficLightHistory: TrpcQueryProcedure<
    z.input<typeof trafficLightHistoryInputSchema>,
    TrafficLightHistoryOutput
  >;
  leadVelocity: TrpcQueryProcedure<z.input<typeof leadVelocityInputSchema>, LeadVelocityOutput>;
  periodComparison: TrpcQueryProcedure<
    z.input<typeof periodComparisonInputSchema>,
    PeriodComparisonOutput
  >;
}

export type AnalyticsRouterRecord = {
  [TKey in keyof AnalyticsRouterRecordFields]: AnalyticsRouterRecordFields[TKey];
};

type AnalyticsRouter = TrpcRouterOf<AnalyticsRouterRecord>;

export function createAnalyticsRouter(deps: AnalyticsRouterDeps): AnalyticsRouter {
  return router({
    trafficLightHistory: anyRoleProcedure
      .input(trafficLightHistoryInputSchema)
      .query(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.analyticsService.trafficLightHistory(input, ctx.session)),
      ),
    leadVelocity: anyRoleProcedure
      .input(leadVelocityInputSchema)
      .query(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.analyticsService.leadVelocity(input, ctx.session)),
      ),
    periodComparison: anyRoleProcedure
      .input(periodComparisonInputSchema)
      .query(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.analyticsService.periodComparison(input, ctx.session)),
      ),
  });
}
