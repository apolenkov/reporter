import {
  AI_PROVIDER_PROFILE_CAPABILITIES,
  type AiProviderConfigurationRead,
  type AiProviderControlRead,
} from "@weeklyreport/shared";

const mistralGeneration = (): AiProviderConfigurationRead["generation"] => ({
  profile: "mistral",
  baseUrl: "https://api.mistral.ai/v1",
  plannerModel: "planner",
  answerModel: "answer",
  reasoningMode: "provider_default",
  reasoningCustomValue: null,
  credentialConfigured: true,
  credentialMaskedSuffix: "••••test",
});

export const revision = (
  lifecycle: AiProviderConfigurationRead["lifecycle"],
  id = lifecycle === "active"
    ? "11111111-1111-4111-8111-111111111111"
    : `11111111-1111-4111-8111-11111111111${lifecycle.length}`,
): AiProviderConfigurationRead => ({
  id,
  lifecycle,
  generation: mistralGeneration(),
  embeddings: {
    mode: "reuse_generation",
    model: "embed",
    dimensions: 3,
  },
  generationCompatibilityIdentity: "generation-identity",
  semanticInputVersion: "v1",
  testResult: null,
  progress: {
    completed: 0,
    total: 0,
    failed: 0,
    elapsedMs: 0,
    finishedAt: null,
  },
  createdAt: new Date(),
  updatedAt: new Date(),
  activatedAt: null,
});

export const control = (active: AiProviderConfigurationRead | null): AiProviderControlRead => ({
  enabled: active?.lifecycle === "active",
  availability: active ? "available" : "not_configured",
  runtimeFailure: null,
  activeRevisionId: active?.id ?? null,
  profileCapabilities: AI_PROVIDER_PROFILE_CAPABILITIES.map(({ profile, roles }) => ({
    profile,
    roles: [...roles],
  })),
  active,
  revisions: active ? [active] : [],
});
