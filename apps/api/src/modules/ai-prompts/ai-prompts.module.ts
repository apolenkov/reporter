import { Module } from "@nestjs/common";

import { ConfigModule } from "../../infrastructure/config/config.module.js";
import { AiPromptPrometheusMetrics } from "../../infrastructure/metrics/ai-prompt.metrics.js";
import { APP_LOGGER } from "../../lib/audit-logger.js";
import type { AppLogger } from "../../lib/logger/logger.js";
import { AiProviderConfigurationRepository, AiProviderModule } from "../ai-provider/index.js";
import { AiPromptService } from "./application/ai-prompt.service.js";
import type { AiPromptTelemetry } from "./application/ai-prompt.service-support.js";
import { AiPromptRepository } from "./infrastructure/ai-prompt.repository.js";

const AI_PROMPT_TELEMETRY = Symbol("AI_PROMPT_TELEMETRY");

@Module({
  imports: [AiProviderModule, ConfigModule],
  providers: [
    AiPromptRepository,
    AiPromptPrometheusMetrics,
    {
      provide: AI_PROMPT_TELEMETRY,
      useFactory: (logger: AppLogger, metrics: AiPromptPrometheusMetrics): AiPromptTelemetry => ({
        audit: {
          record: (event) => {
            logger.info("ai_prompt.audit", { ...event });
          },
        },
        metrics,
      }),
      inject: [APP_LOGGER, AiPromptPrometheusMetrics],
    },
    {
      provide: AiPromptService,
      useFactory: (
        repository: AiPromptRepository,
        providerRepository: AiProviderConfigurationRepository,
        telemetry: AiPromptTelemetry,
      ) => new AiPromptService(repository, providerRepository, telemetry),
      inject: [AiPromptRepository, AiProviderConfigurationRepository, AI_PROMPT_TELEMETRY],
    },
  ],
  exports: [AiPromptService],
})
export class AiPromptsModule {}
