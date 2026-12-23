import type { EnvConfig } from "../../../infrastructure/config/env.schema.js";
import type { AiComposedPromptSet } from "../../ai-prompts/index.js";
import type { AesGcmCredentialCodec, StoredAiProviderRevision } from "../../ai-provider/index.js";
import { toSharedProfile } from "../../ai-provider/index.js";
import { OpenAiCompatiblePlannerAdapter } from "../infrastructure/openai-compatible.adapters.js";
import { OpenAiCompatibleAnswerAdapter } from "../infrastructure/openai-compatible.answer-adapter.js";
import { OpenAiCompatibleEmbeddingAdapter } from "../infrastructure/openai-compatible.embedding-adapter.js";
import { OpenAiCompatibleTransport } from "../infrastructure/openai-compatible/openai-compatible.transport.js";
import { runtimeOnlyAnswererWithRepair, runtimeOnlyPlannerWithRepair } from "../search.runtime.js";
import type {
  EmbeddingPort,
  ReportAssistantAnswerPort,
  ReportAssistantCitationRepairPort,
  ReportAssistantPlannerPort,
  ReportAssistantPlannerRepairPort,
} from "./report-assistant/report-assistant.ports.js";
import type { SemanticEmbeddingScope } from "./report-assistant-2/semantic-embedding.repository.js";

export type RuntimeClients = Readonly<{
  planner: ReportAssistantPlannerPort & ReportAssistantPlannerRepairPort;
  answerer: ReportAssistantAnswerPort & ReportAssistantCitationRepairPort;
  embeddings: EmbeddingPort;
  scope: SemanticEmbeddingScope;
  model: string;
}>;

type RuntimeClientEnvironment = Pick<
  EnvConfig,
  | "REPORT_ASSISTANT_PROVIDER_TIMEOUT_MS"
  | "REPORT_ASSISTANT_PLANNER_MAX_TOKENS"
  | "REPORT_ASSISTANT_ANSWER_MAX_TOKENS"
  | "REPORT_ASSISTANT_EMBEDDING_BATCH_SIZE"
  | "REPORT_ASSISTANT_EMBEDDING_TOKEN_BUDGET"
>;

type RuntimeErrorFactory = () => Error;

const required = <Value>(value: Value | null, createError: RuntimeErrorFactory): Value => {
  if (value === null) throw createError();
  return value;
};

const requiredEmbeddingCredential = <Value>(value: Value | null): Value =>
  required(value, () => new Error("Embedding credential is not configured"));

const decryptCredential = (
  codec: AesGcmCredentialCodec,
  revision: StoredAiProviderRevision,
  role: "generation" | "embeddings",
): string =>
  codec.decrypt(
    {
      ciphertext:
        role === "generation"
          ? revision.generationCredentialCiphertext
          : requiredEmbeddingCredential(revision.embeddingCredentialCiphertext),
      nonce:
        role === "generation"
          ? revision.generationCredentialNonce
          : requiredEmbeddingCredential(revision.embeddingCredentialNonce),
      tag:
        role === "generation"
          ? revision.generationCredentialTag
          : requiredEmbeddingCredential(revision.embeddingCredentialTag),
      keyVersion:
        role === "generation"
          ? revision.generationCredentialKeyVersion
          : requiredEmbeddingCredential(revision.embeddingCredentialKeyVersion),
      maskedSuffix:
        role === "generation"
          ? revision.generationCredentialMaskedSuffix
          : requiredEmbeddingCredential(revision.embeddingCredentialMaskedSuffix),
    },
    { revisionId: revision.id, role },
  );

type RuntimeClientDependencies = Readonly<{
  codec: AesGcmCredentialCodec;
  env: RuntimeClientEnvironment;
  createError: RuntimeErrorFactory;
}>;

const createTransports = (
  revision: StoredAiProviderRevision,
  { codec, env, createError }: RuntimeClientDependencies,
) => {
  const generation = new OpenAiCompatibleTransport({
    baseUrl: revision.generationBaseUrl,
    credential: decryptCredential(codec, revision, "generation"),
    timeoutMs: env.REPORT_ASSISTANT_PROVIDER_TIMEOUT_MS,
  });
  const embedding =
    revision.embeddingMode === "reuse_generation"
      ? generation
      : new OpenAiCompatibleTransport({
          baseUrl: required(revision.embeddingBaseUrl, createError),
          credential: decryptCredential(codec, revision, "embeddings"),
          timeoutMs: env.REPORT_ASSISTANT_PROVIDER_TIMEOUT_MS,
        });
  return { generation, embedding };
};

const createGenerationClients = (
  revision: StoredAiProviderRevision,
  prompts: AiComposedPromptSet | null,
  { transport, env }: { transport: OpenAiCompatibleTransport; env: RuntimeClientEnvironment },
): Pick<RuntimeClients, "planner" | "answerer"> => {
  const reasoning = {
    profile: toSharedProfile(revision.generationProfile),
    mode: revision.reasoningMode,
    customValue: revision.reasoningCustomValue,
  } as const;
  const planner = prompts
    ? new OpenAiCompatiblePlannerAdapter(transport, {
        model: revision.plannerModel,
        maxTokens: env.REPORT_ASSISTANT_PLANNER_MAX_TOKENS,
        reasoning,
        prompts,
      })
    : runtimeOnlyPlannerWithRepair();
  const answerer = prompts
    ? new OpenAiCompatibleAnswerAdapter(transport, {
        model: revision.answerModel,
        maxTokens: env.REPORT_ASSISTANT_ANSWER_MAX_TOKENS,
        reasoning,
        prompts,
      })
    : runtimeOnlyAnswererWithRepair();
  return { planner, answerer };
};

const embeddingScope = (
  revision: StoredAiProviderRevision,
  dimensions: number,
  createError: RuntimeErrorFactory,
): SemanticEmbeddingScope => ({
  embeddingScopeIdentity: revision.embeddingScopeIdentity,
  provider:
    revision.embeddingMode === "reuse_generation"
      ? revision.generationEndpointIdentity
      : required(revision.embeddingEndpointIdentity, createError),
  model: revision.embeddingModel,
  inputVersion: revision.semanticInputVersion,
  dimensions,
});

export const createRuntimeClients = (
  revision: StoredAiProviderRevision,
  prompts: AiComposedPromptSet | null,
  dependencies: RuntimeClientDependencies,
): RuntimeClients => {
  const { env, createError } = dependencies;
  const dimensions = required(revision.embeddingDimensions, createError);
  const transports = createTransports(revision, dependencies);
  const generation = createGenerationClients(revision, prompts, {
    transport: transports.generation,
    env,
  });
  const embeddings = new OpenAiCompatibleEmbeddingAdapter(transports.embedding, {
    model: revision.embeddingModel,
    dimensions,
    batchSize: env.REPORT_ASSISTANT_EMBEDDING_BATCH_SIZE,
    tokenBudget: env.REPORT_ASSISTANT_EMBEDDING_TOKEN_BUDGET,
  });
  return {
    ...generation,
    embeddings,
    scope: embeddingScope(revision, dimensions, createError),
    model: `${toSharedProfile(revision.generationProfile)}:${revision.answerModel}`,
  };
};
