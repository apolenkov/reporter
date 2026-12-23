import { getQueueToken } from "@nestjs/bullmq";
import type { Provider } from "@nestjs/common";

import type { JobEnqueuer } from "../../infrastructure/bullmq/email-reminder/job-enqueuer.js";
import { ENV_CONFIG } from "../../infrastructure/config/config.module.js";
import type { EnvConfig } from "../../infrastructure/config/env.schema.js";
import { AiProviderPrometheusMetrics } from "../../infrastructure/metrics/ai-provider.metrics.js";
import { ReportAssistantResourceGuard } from "../../infrastructure/throttler/report-assistant-resource-guard.js";
import { APP_LOGGER } from "../../lib/audit-logger.js";
import type { AppLogger } from "../../lib/logger/logger.js";
import {
  AI_PROVIDER_CAPABILITY_TESTER,
  AI_PROVIDER_PREPARATION_COORDINATOR,
  AI_PROVIDER_TEST_ENQUEUER,
  AI_PROVIDER_TEST_QUEUE_NAME,
  AI_RUNTIME_HEALTH,
  AiProviderConfigurationService,
  AiProviderTestBullmqEnqueuer,
  type AiProviderTestEnqueuer,
  AiProviderTestProcessor,
  type AiRuntimeHealth,
  RedisAiRuntimeHealth,
} from "../ai-provider/index.js";
import { AiRuntimeResolver } from "./application/ai-runtime.resolver.js";
import { REPORT_ASSISTANT_TELEMETRY } from "./application/report-assistant-2/report-assistant.telemetry.js";
import { SearchService } from "./application/report-assistant-2/search.service.js";
import { SEMANTIC_INDEX_ENQUEUER } from "./application/report-assistant-2/semantic-index.enqueuer.js";
import { SemanticPreparationCoordinator } from "./application/report-assistant-2/semantic-preparation.coordinator.js";
import { AiRuntimeConfigurationRepository } from "./infrastructure/ai-runtime-configuration.prisma-repository.js";
import { OpenAiCompatibleCapabilityTester } from "./infrastructure/openai-compatible.capability-tester.js";
import { ReportAssistantHealthTelemetry } from "./infrastructure/openai-compatible/report-assistant-health-telemetry.adapter.js";
import { ReportAssistantPrometheusTelemetry } from "./infrastructure/openai-compatible/report-assistant-prometheus-telemetry.adapter.js";
import { ReportSearchPrismaRepository } from "./infrastructure/report-search/report-search.prisma-repository.js";
import { SearchPrismaRepository } from "./infrastructure/report-search/search.prisma-repository.js";
import { SemanticEmbeddingPrismaRepository } from "./infrastructure/semantic-embedding/semantic-embedding.prisma-repository.js";
import { SemanticIndexProcessor } from "./infrastructure/semantic-embedding/semantic-index.processor.js";
import {
  SEMANTIC_INDEX_QUEUE_NAME,
  SemanticIndexBullmqEnqueuer,
} from "./infrastructure/semantic-embedding/semantic-index.queue.js";
import { SemanticIndexPrismaSourceLoader } from "./infrastructure/semantic-embedding/semantic-index.source.prisma-loader.js";
import { reportAssistantProvider } from "./search.report-assistant.provider.js";

const createProviderTestProviders = (): Provider[] => [
  {
    provide: AI_PROVIDER_TEST_ENQUEUER,
    useFactory: (queue: JobEnqueuer): AiProviderTestEnqueuer =>
      new AiProviderTestBullmqEnqueuer(queue),
    inject: [getQueueToken(AI_PROVIDER_TEST_QUEUE_NAME)],
  },
  {
    provide: AI_PROVIDER_CAPABILITY_TESTER,
    useFactory: (env: EnvConfig) =>
      new OpenAiCompatibleCapabilityTester({
        timeoutMs: env.REPORT_ASSISTANT_PROVIDER_TIMEOUT_MS,
        plannerMaxTokens: env.REPORT_ASSISTANT_PLANNER_MAX_TOKENS,
        answerMaxTokens: env.REPORT_ASSISTANT_ANSWER_MAX_TOKENS,
        embeddingBatchSize: env.REPORT_ASSISTANT_EMBEDDING_BATCH_SIZE,
        embeddingTokenBudget: env.REPORT_ASSISTANT_EMBEDDING_TOKEN_BUDGET,
      }),
    inject: [ENV_CONFIG],
  },
];

const createRuntimeHealthProviders = (): Provider[] => [
  {
    provide: AI_RUNTIME_HEALTH,
    useFactory: (env: EnvConfig) => new RedisAiRuntimeHealth(env),
    inject: [ENV_CONFIG],
  },
  {
    provide: REPORT_ASSISTANT_TELEMETRY,
    useFactory: (health: AiRuntimeHealth) =>
      new ReportAssistantHealthTelemetry(new ReportAssistantPrometheusTelemetry(), health),
    inject: [AI_RUNTIME_HEALTH],
  },
];

const createRuntimeClassProviders = (): Provider[] => [
  {
    provide: AiRuntimeResolver,
    useClass: AiRuntimeResolver,
  },
  {
    provide: AI_PROVIDER_PREPARATION_COORDINATOR,
    useClass: SemanticPreparationCoordinator,
  },
  {
    provide: AiProviderConfigurationService,
    useClass: AiProviderConfigurationService,
  },
  {
    provide: AiProviderTestProcessor,
    useClass: AiProviderTestProcessor,
  },
  {
    provide: SemanticIndexProcessor,
    useClass: SemanticIndexProcessor,
  },
];

const createRequestPathProviders = (): Provider[] => [
  {
    provide: ReportAssistantResourceGuard,
    useFactory: (env: EnvConfig, logger: AppLogger) =>
      new ReportAssistantResourceGuard(env, logger),
    inject: [ENV_CONFIG, APP_LOGGER],
  },
  {
    provide: SearchService,
    useFactory: (repo: SearchPrismaRepository, logger: AppLogger) =>
      new SearchService(repo, logger.child({ service: "SearchService" })),
    inject: [SearchPrismaRepository, APP_LOGGER],
  },
];

export const createSearchProviders = (): Provider[] => [
  SearchPrismaRepository,
  ReportSearchPrismaRepository,
  SemanticEmbeddingPrismaRepository,
  SemanticIndexPrismaSourceLoader,
  AiRuntimeConfigurationRepository,
  AiProviderPrometheusMetrics,
  ...createProviderTestProviders(),
  ...createRuntimeHealthProviders(),
  {
    provide: SEMANTIC_INDEX_ENQUEUER,
    useFactory: (queue: JobEnqueuer) => new SemanticIndexBullmqEnqueuer(queue),
    inject: [getQueueToken(SEMANTIC_INDEX_QUEUE_NAME)],
  },
  ...createRuntimeClassProviders(),
  reportAssistantProvider,
  ...createRequestPathProviders(),
];
