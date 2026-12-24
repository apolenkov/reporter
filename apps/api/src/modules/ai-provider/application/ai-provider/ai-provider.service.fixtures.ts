import { AiProviderLifecycle, AiProviderProfile, AiProviderReasoningMode } from "@prisma/client";
import { type Mock } from "vitest";

import type {
  AiProviderActivationReadiness,
  AiProviderConfigurationRepository,
  NewAiProviderRevision,
  StoredAiProviderControl,
  StoredAiProviderRevision,
} from "../../infrastructure/ai-provider/ai-provider.repository.js";
import { AesGcmCredentialCodec } from "../../infrastructure/ai-provider/credential-codec.js";
import { AI_PROVIDER_TEST_SUITE_VERSION } from "../../infrastructure/ai-provider-test.queue.js";

/** 32 bytes of the test AES key spelled in hex, the shape the codec takes. */
const KEY_HEX_LENGTH = 64;

const KEY = "a".repeat(KEY_HEX_LENGTH);

export const codec = new AesGcmCredentialCodec(KEY, 1);

export const now = new Date("2026-08-10T00:00:00.000Z");

export const revisionId = "11111111-1111-4111-8111-111111111111";

export const activeId = "22222222-2222-4222-8222-222222222222";

export const encrypted = codec.encrypt("secret-provider-key", {
  revisionId,
  role: "generation",
});

const generationFields = (id: string) => {
  const credential = codec.encrypt("secret-provider-key", {
    revisionId: id,
    role: "generation",
  });
  return {
    generationProfile: AiProviderProfile.mistral,
    generationBaseUrl: "https://api.mistral.ai/v1",
    generationEndpointIdentity: "mistral:stable-endpoint",
    plannerModel: "planner",
    answerModel: "answer",
    reasoningMode: AiProviderReasoningMode.provider_default,
    generationCredentialCiphertext: credential.ciphertext,
    generationCredentialNonce: credential.nonce,
    generationCredentialTag: credential.tag,
    generationCredentialKeyVersion: credential.keyVersion,
    generationCredentialMaskedSuffix: credential.maskedSuffix,
  } satisfies Partial<StoredAiProviderRevision>;
};

const embeddingFields = () =>
  ({
    embeddingModel: "embed",
    embeddingDimensions: 1024,
    semanticInputVersion: "report-assistant/v1",
    embeddingMode: "reuse_generation",
    embeddingProfile: null,
    embeddingBaseUrl: null,
    embeddingEndpointIdentity: null,
    embeddingCredentialCiphertext: null,
    embeddingCredentialNonce: null,
    embeddingCredentialTag: null,
    embeddingCredentialKeyVersion: null,
    embeddingCredentialMaskedSuffix: null,
  }) satisfies Partial<StoredAiProviderRevision>;

const testEvidenceFields = () =>
  ({
    generationCompatibilityIdentity: "generation-identity",
    embeddingScopeIdentity: "embedding-identity",
    compositeTestIdentity: "composite-identity",
    testResult: passedResult,
    latestExecution: {
      id: "44444444-4444-4444-8444-444444444444",
      testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION,
      state: "completed",
      outcome: "passed",
      failureCode: null,
      checks: [],
      requestedAt: now,
      startedAt: now,
      completedAt: now,
    },
    testedAt: now,
  }) satisfies Partial<StoredAiProviderRevision>;

const preparationFields = () =>
  ({
    preparationCompleted: 0,
    preparationTotal: 0,
    preparationFailed: 0,
    preparationStartedAt: null,
    preparationFinishedAt: null,
    preparationElapsedMs: 0,
    activatedAt: null,
    supersededAt: null,
    createdAt: now,
    updatedAt: now,
  }) satisfies Partial<StoredAiProviderRevision>;

export const revision = (
  id: string,
  overrides: Partial<StoredAiProviderRevision> = {},
): StoredAiProviderRevision => ({
  id,
  ...generationFields(id),
  ...embeddingFields(),
  lifecycle: AiProviderLifecycle.draft,
  ...testEvidenceFields(),
  ...preparationFields(),
  reasoningCustomValue: overrides.reasoningCustomValue ?? null,
  ...overrides,
});

export const control = (active: StoredAiProviderRevision | null): StoredAiProviderControl => ({
  id: "singleton",
  activeConfigurationId: active?.id ?? null,
  enabled: active?.lifecycle === AiProviderLifecycle.active,
  createdAt: now,
  updatedAt: now,
  activeConfiguration: active,
  revisions: active ? [active] : [],
});

export const env = {
  AI_PROVIDER_ALLOWED_ORIGINS: "https://api.mistral.ai,https://openrouter.ai",
  REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED: true,
  REPORT_ASSISTANT_INPUT_VERSION: "report-assistant/v1",
} as const;

export const passedResult = {
  status: "passed" as const,
  generation: {
    status: "passed" as const,
    capabilities: ["authentication", "planner_tool_call", "structured_answer", "token_usage"].map(
      (capability) => ({ capability, status: "passed" as const }),
    ),
  },
  embeddings: {
    status: "passed" as const,
    capabilities: ["authentication", "batch_embeddings"].map((capability) => ({
      capability,
      status: "passed" as const,
    })),
  },
  testedAt: now.toISOString(),
};

export interface RepositoryHarness {
  getControl: Mock<() => Promise<StoredAiProviderControl | null>>;
  getRevision: Mock<(id: string) => Promise<StoredAiProviderRevision | null>>;
  createDraft: Mock<(input: NewAiProviderRevision) => Promise<StoredAiProviderRevision>>;
  setTestResult: Mock<AiProviderConfigurationRepository["setTestResult"]>;
  updateProgress: Mock<AiProviderConfigurationRepository["updateProgress"]>;
  activateRevision: Mock<
    (id: string, at: Date, readiness: AiProviderActivationReadiness) => Promise<boolean>
  >;
  disable: Mock<() => Promise<void>>;
  discardDisposable: Mock<(id: string) => Promise<boolean>>;
}
