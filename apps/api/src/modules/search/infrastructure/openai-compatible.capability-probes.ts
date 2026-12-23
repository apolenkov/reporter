import type {
  AiProviderCapabilityRuntimeConfig,
  ResolvedCompositeProviderProfile,
} from "../../ai-provider/index.js";
import { embeddingLane, generationLane } from "./openai-compatible.capability-probes.lanes.js";
import {
  type CapabilityProbeResult,
  type CapabilityStatus,
  type EmbeddingLaneResult,
  type GenerationLaneResult,
  statusOf,
} from "./openai-compatible.capability-probes.support.js";
import type { OpenAiCompatibleTransport } from "./openai-compatible/openai-compatible.transport.js";

export type CompositeCapabilityProbeOutput = Readonly<{
  status: CapabilityStatus;
  generation: Readonly<{
    status: CapabilityStatus;
    capabilities: readonly CapabilityProbeResult[];
  }>;
  embeddings: Readonly<{
    status: CapabilityStatus;
    capabilities: readonly CapabilityProbeResult[];
  }>;
  embeddingDimensions: number | null;
}>;

interface CompositeCapabilityProbeInput {
  readonly transports: Readonly<{
    generation: OpenAiCompatibleTransport;
    embeddings: OpenAiCompatibleTransport;
  }>;
  readonly profile: ResolvedCompositeProviderProfile;
  readonly plannerMaxTokens: number;
  readonly answerMaxTokens: number;
  readonly runtime?: AiProviderCapabilityRuntimeConfig;
}

/** A shared connection that already failed for generation is not probed again. */
const embeddingsAfterGeneration = async (
  { profile, transports }: CompositeCapabilityProbeInput,
  generation: GenerationLaneResult,
): Promise<EmbeddingLaneResult> => {
  const reused = profile.embeddings.mode === "reuse_generation";
  if (reused && generation.connectionFailed) {
    return {
      status: generation.status,
      capabilities: [],
      dimensions: null,
      connectionFailed: true,
    };
  }
  return embeddingLane(transports.embeddings, profile.embeddings.effective);
};

export const runCompositeCapabilityProbes = async (
  input: CompositeCapabilityProbeInput,
): Promise<CompositeCapabilityProbeOutput> => {
  const generation = await generationLane(
    input.transports.generation,
    input.profile.generation,
    input,
  );
  const embeddings = await embeddingsAfterGeneration(input, generation);
  const status = statusOf([...generation.capabilities, ...embeddings.capabilities]);
  return {
    status,
    generation: {
      status: generation.status,
      capabilities: generation.capabilities,
    },
    embeddings: {
      status: embeddings.status,
      capabilities: embeddings.capabilities,
    },
    embeddingDimensions: embeddings.dimensions,
  };
};
