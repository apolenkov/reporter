import { Inject, Injectable } from "@nestjs/common";
import type { AiProviderReasoningMode } from "@weeklyreport/shared";

import { ENV_CONFIG } from "../../../infrastructure/config/config.module.js";
import type { EnvConfig } from "../../../infrastructure/config/env.schema.js";
import type { AiComposedPromptSet } from "../../ai-prompts/index.js";
import {
  AesGcmCredentialCodec,
  AiProviderConfigurationRepository,
  type StoredAiProviderRevision,
} from "../../ai-provider/index.js";
import { AiRuntimeConfigurationRepository } from "../infrastructure/ai-runtime-configuration.prisma-repository.js";
import { SemanticEmbeddingPrismaRepository } from "../infrastructure/semantic-embedding/semantic-embedding.prisma-repository.js";
import { createRuntimeClients, type RuntimeClients } from "./ai-runtime.clients.js";
import type {
  EmbeddingPort,
  ReportAssistantAnswerPort,
  ReportAssistantCitationRepairPort,
  ReportAssistantPlannerPort,
  ReportAssistantPlannerRepairPort,
} from "./report-assistant/report-assistant.ports.js";
import type {
  SemanticEmbeddingRepository,
  SemanticEmbeddingScope,
} from "./report-assistant-2/semantic-embedding.repository.js";
import {
  SEMANTIC_INDEX_ENQUEUER,
  type SemanticIndexEnqueuer,
} from "./report-assistant-2/semantic-index.enqueuer.js";
import { SemanticRetrievalService } from "./semantic-preparation/semantic-retrieval.service.js";

export type AiRuntimeSnapshot = Readonly<{
  revisionId: string;
  generationCompatibilityIdentity: string;
  embeddingScopeIdentity: string;
  featureKey: string | null;
  promptRevisionId: string | null;
  servingContractVersion: string | null;
  coreContractVersion: string | null;
  prompts: AiComposedPromptSet | null;
  reasoningMode: AiProviderReasoningMode;
  reasoningCustomValue: string | null;
  planner: ReportAssistantPlannerPort & ReportAssistantPlannerRepairPort;
  answerer: ReportAssistantAnswerPort & ReportAssistantCitationRepairPort;
  embeddings: EmbeddingPort;
  semanticRetrieval: SemanticRetrievalService;
  scope: SemanticEmbeddingScope;
  model: string;
}>;

export type AiRuntimeResolverPort = Readonly<{
  resolveActive(): Promise<AiRuntimeSnapshot | null>;
  resolveExact(revisionId: string): Promise<AiRuntimeSnapshot>;
}>;

export class AiRuntimeNotConfiguredError extends Error {
  constructor() {
    super("AI provider is not configured");
    this.name = "AiRuntimeNotConfiguredError";
  }
}

const CLIENT_CACHE_LIMIT = 4;

type RuntimePrompt = Pick<
  AiRuntimeSnapshot,
  "prompts" | "featureKey" | "promptRevisionId" | "servingContractVersion" | "coreContractVersion"
>;

const clientCacheKey = (
  revision: StoredAiProviderRevision,
  prompts: AiComposedPromptSet | null,
): string => {
  // Exact embedding workers intentionally have no generation prompts. The
  // active assistant has a persisted prompt identity, so its client set is
  // kept separate even when both snapshots use the same provider revision.
  const promptIdentity = prompts
    ? `prompt:${prompts.servingContractVersion}:${prompts.contentHash}`
    : "embedding-only";
  return [
    revision.id,
    promptIdentity,
    revision.generationCompatibilityIdentity,
    revision.embeddingScopeIdentity,
  ].join(":");
};

@Injectable()
export class AiRuntimeResolver implements AiRuntimeResolverPort {
  private readonly clients = new Map<string, RuntimeClients>();

  constructor(
    @Inject(AiProviderConfigurationRepository)
    private readonly repository: AiProviderConfigurationRepository,
    @Inject(AesGcmCredentialCodec)
    private readonly codec: AesGcmCredentialCodec,
    @Inject(SemanticEmbeddingPrismaRepository)
    private readonly semanticRepository: SemanticEmbeddingRepository,
    @Inject(SEMANTIC_INDEX_ENQUEUER)
    private readonly semanticEnqueuer: SemanticIndexEnqueuer,
    @Inject(ENV_CONFIG)
    private readonly env: Pick<
      EnvConfig,
      | "REPORT_ASSISTANT_PROVIDER_TIMEOUT_MS"
      | "REPORT_ASSISTANT_PLANNER_MAX_TOKENS"
      | "REPORT_ASSISTANT_ANSWER_MAX_TOKENS"
      | "REPORT_ASSISTANT_EMBEDDING_BATCH_SIZE"
      | "REPORT_ASSISTANT_EMBEDDING_TOKEN_BUDGET"
      | "REPORT_ASSISTANT_SIMILARITY_THRESHOLD"
      | "REPORT_ASSISTANT_READ_THROUGH_LIMIT"
      | "REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED"
    >,
    @Inject(AiRuntimeConfigurationRepository)
    private readonly configurationRepository: Pick<
      AiRuntimeConfigurationRepository,
      "resolveReportAssistant"
    >,
  ) {}

  async resolveActive(): Promise<AiRuntimeSnapshot | null> {
    if (!this.env.REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED) {
      return null;
    }
    const configuration = await this.configurationRepository.resolveReportAssistant();
    return configuration ? this.resolveRevision(configuration.provider, configuration) : null;
  }

  async resolveExact(revisionId: string): Promise<AiRuntimeSnapshot> {
    if (!this.env.REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED) {
      throw new AiRuntimeNotConfiguredError();
    }
    const revision = await this.repository.getRevision(revisionId);
    if (!revision) throw new AiRuntimeNotConfiguredError();
    return this.resolveRevision(revision, {
      prompts: null,
      featureKey: null,
      promptRevisionId: null,
      servingContractVersion: null,
      coreContractVersion: null,
    });
  }

  private resolveRevision(
    revision: StoredAiProviderRevision,
    prompt: RuntimePrompt,
  ): AiRuntimeSnapshot {
    const { prompts, featureKey, promptRevisionId, servingContractVersion, coreContractVersion } =
      prompt;
    const clients = this.clientsFor(revision, prompts);
    return {
      revisionId: revision.id,
      generationCompatibilityIdentity: revision.generationCompatibilityIdentity,
      embeddingScopeIdentity: revision.embeddingScopeIdentity,
      featureKey,
      promptRevisionId,
      servingContractVersion,
      coreContractVersion,
      prompts,
      reasoningMode: revision.reasoningMode,
      reasoningCustomValue: revision.reasoningCustomValue,
      planner: clients.planner,
      answerer: clients.answerer,
      embeddings: clients.embeddings,
      semanticRetrieval: this.createSemanticRetrieval(revision.id, clients),
      scope: clients.scope,
      model: clients.model,
    };
  }

  private clientsFor(
    revision: StoredAiProviderRevision,
    prompts: AiComposedPromptSet | null,
  ): RuntimeClients {
    return this.getOrCreateClients(clientCacheKey(revision, prompts), () =>
      createRuntimeClients(revision, prompts, {
        codec: this.codec,
        env: this.env,
        createError: () => new AiRuntimeNotConfiguredError(),
      }),
    );
  }

  private createSemanticRetrieval(
    revisionId: string,
    clients: RuntimeClients,
  ): SemanticRetrievalService {
    return new SemanticRetrievalService(clients.embeddings, this.semanticRepository, {
      configurationRevisionId: revisionId,
      scope: clients.scope,
      similarityThreshold: this.env.REPORT_ASSISTANT_SIMILARITY_THRESHOLD,
      readThroughLimit: this.env.REPORT_ASSISTANT_READ_THROUGH_LIMIT,
      enqueuer: this.semanticEnqueuer,
    });
  }

  private getOrCreateClients(cacheKey: string, create: () => RuntimeClients): RuntimeClients {
    const cached = this.clients.get(cacheKey);
    if (cached) {
      this.clients.delete(cacheKey);
      this.clients.set(cacheKey, cached);
      return cached;
    }
    const clients = create();
    this.clients.set(cacheKey, clients);
    while (this.clients.size > CLIENT_CACHE_LIMIT) {
      const oldestKey = this.clients.keys().next().value;
      if (oldestKey === undefined) break;
      this.clients.delete(oldestKey);
    }
    return clients;
  }
}
