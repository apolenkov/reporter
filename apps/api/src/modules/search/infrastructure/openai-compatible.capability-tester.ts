import type { Prisma } from "@prisma/client";

import type {
  AiProviderCapabilityRuntimeConfig,
  AiProviderCapabilityTester,
  ResolvedCompositeProviderProfile,
} from "../../ai-provider/index.js";
import {
  type CompositeCapabilityProbeOutput,
  runCompositeCapabilityProbes,
} from "./openai-compatible.capability-probes.js";
import {
  type OpenAiCompatibleFetch,
  OpenAiCompatibleTransport,
} from "./openai-compatible/openai-compatible.transport.js";

type CapabilityTestOutcome = Readonly<{
  result: Prisma.JsonValue;
  embeddingDimensions: number | null;
}>;

type ProviderCredentials = Readonly<{ generation: string; embeddings: string }>;

const storedProbeResult = (probe: CompositeCapabilityProbeOutput): Prisma.JsonValue => ({
  status: probe.status,
  generation: {
    ...probe.generation,
    capabilities: [...probe.generation.capabilities],
  },
  embeddings: {
    ...probe.embeddings,
    capabilities: [...probe.embeddings.capabilities],
  },
  testedAt: new Date().toISOString(),
});

export class OpenAiCompatibleCapabilityTester implements AiProviderCapabilityTester {
  constructor(
    private readonly config: Readonly<{
      timeoutMs: number;
      plannerMaxTokens: number;
      answerMaxTokens: number;
      embeddingBatchSize: number;
      embeddingTokenBudget: number;
    }>,
    private readonly fetcher?: OpenAiCompatibleFetch,
  ) {}

  async test(
    profile: ResolvedCompositeProviderProfile,
    credentials: ProviderCredentials,
    runtime?: AiProviderCapabilityRuntimeConfig,
  ): Promise<CapabilityTestOutcome> {
    if (this.config.embeddingBatchSize < 2 || this.config.embeddingTokenBudget < 1) {
      throw new Error("Embedding capability probe requires a batch budget");
    }
    const probe = await runCompositeCapabilityProbes({
      transports: this.openTransports(profile, credentials),
      profile,
      plannerMaxTokens: this.config.plannerMaxTokens,
      answerMaxTokens: this.config.answerMaxTokens,
      ...(runtime ? { runtime } : {}),
    });
    return {
      result: storedProbeResult(probe),
      embeddingDimensions: probe.embeddingDimensions,
    };
  }

  private openTransports(
    profile: ResolvedCompositeProviderProfile,
    credentials: ProviderCredentials,
  ) {
    const generation = this.openTransport(profile.generation.baseUrl, credentials.generation);
    const embeddings =
      profile.embeddings.mode === "reuse_generation"
        ? generation
        : this.openTransport(profile.embeddings.connection.baseUrl, credentials.embeddings);
    return { generation, embeddings };
  }

  private openTransport(baseUrl: string, credential: string): OpenAiCompatibleTransport {
    return new OpenAiCompatibleTransport({
      baseUrl,
      credential,
      timeoutMs: this.config.timeoutMs,
      ...(this.fetcher ? { fetcher: this.fetcher } : {}),
    });
  }
}
