import { aiProviderAvailabilityReadSchema } from "@weeklyreport/shared";

import type { AiProviderConfigurationService } from "../../../modules/ai-provider/index.js";
import { withDomainErrorMapping } from "../trpc/trpc.error-mapper.js";
import { protectedProcedure, router } from "../trpc/trpc.middleware.js";

export interface AiRouterDeps {
  aiProviderService: AiProviderConfigurationService;
}

function createAiRouterImpl(deps: AiRouterDeps) {
  return router({
    availability: protectedProcedure
      .output(aiProviderAvailabilityReadSchema)
      .query(() => withDomainErrorMapping(() => deps.aiProviderService.availability())),
  });
}
export function createAiRouter(
  ...args: Parameters<typeof createAiRouterImpl>
): ReturnType<typeof createAiRouterImpl> {
  return createAiRouterImpl(...args);
}
