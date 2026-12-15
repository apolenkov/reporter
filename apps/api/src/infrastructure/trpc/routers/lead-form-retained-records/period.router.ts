import { z } from "zod";

import type { PeriodService } from "../../../../modules/period/index.js";
import { withDomainErrorMapping } from "../../trpc/trpc.error-mapper.js";
import {
  captureMutationAuditInputMiddleware,
  headProcedure,
  router,
  type TrpcMutationProcedure,
  type TrpcRouterOf,
} from "../../trpc/trpc.middleware.js";

interface PeriodRouterDeps {
  periodService: PeriodService;
}

const periodTargetInputSchema = z.object({ reportId: z.uuid() });

interface PeriodRouterRecordFields {
  publish: TrpcMutationProcedure<
    z.input<typeof periodTargetInputSchema>,
    Awaited<ReturnType<PeriodService["publishPeriod"]>>
  >;
  reopen: TrpcMutationProcedure<
    z.input<typeof periodTargetInputSchema>,
    Awaited<ReturnType<PeriodService["reopenPeriod"]>>
  >;
}

export type PeriodRouterRecord = {
  [TKey in keyof PeriodRouterRecordFields]: PeriodRouterRecordFields[TKey];
};

type PeriodRouter = TrpcRouterOf<PeriodRouterRecord>;

export function createPeriodRouter(deps: PeriodRouterDeps): PeriodRouter {
  return router({
    publish: headProcedure
      .input(periodTargetInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.periodService.publishPeriod(input.reportId, ctx.session)),
      ),

    reopen: headProcedure
      .input(periodTargetInputSchema)
      .use(captureMutationAuditInputMiddleware)
      .mutation(({ input, ctx }) =>
        withDomainErrorMapping(() => deps.periodService.reopenPeriod(input.reportId, ctx.session)),
      ),
  });
}
