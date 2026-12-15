import {
  type AiProviderAvailabilityRead,
  aiProviderAvailabilityReadSchema,
} from "@weeklyreport/shared";

import type { AiProviderConfigurationService } from "../../../modules/ai-provider/index.js";
import { withDomainErrorMapping } from "../trpc/trpc.error-mapper.js";
import {
  protectedProcedure,
  router,
  type TrpcQueryProcedure,
  type TrpcRouterOf,
} from "../trpc/trpc.middleware.js";

interface AiRouterDeps {
  aiProviderService: AiProviderConfigurationService;
}

interface AiRouterRecordFields {
  availability: TrpcQueryProcedure<void, AiProviderAvailabilityRead>;
}

export type AiRouterRecord = { [TKey in keyof AiRouterRecordFields]: AiRouterRecordFields[TKey] };

type AiRouter = TrpcRouterOf<AiRouterRecord>;

export function createAiRouter(deps: AiRouterDeps): AiRouter {
  return router({
    availability: protectedProcedure
      .output(aiProviderAvailabilityReadSchema)
      .query(() => withDomainErrorMapping(() => deps.aiProviderService.availability())),
  });
}
