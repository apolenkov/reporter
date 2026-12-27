import {
  AI_PROVIDER_PROFILE_CAPABILITIES,
  type AiProviderConfigurationRead,
  type AiProviderControlRead,
} from "@weeklyreport/shared";

const PROVIDER_DATE = "2026-08-10T00:00:00.000Z";
const PROVIDER_ID = "33333333-3333-4333-8333-333333333333";
const provider: AiProviderConfigurationRead = {
  id: PROVIDER_ID,
  lifecycle: "active",
  generation: {
    profile: "mistral",
    baseUrl: "https://api.mistral.ai/v1",
    plannerModel: "planner",
    answerModel: "answer",
    reasoningMode: "provider_default",
    reasoningCustomValue: null,
    credentialConfigured: true,
    credentialMaskedSuffix: "••••abcd",
  },
  embeddings: {
    mode: "reuse_generation",
    model: "embed",
    dimensions: 1024,
  },
  generationCompatibilityIdentity: "generation-identity",
  semanticInputVersion: "report-assistant/v1",
  testResult: null,
  progress: {
    completed: 0,
    total: 0,
    failed: 0,
    elapsedMs: 0,
    finishedAt: null,
  },
  createdAt: new Date(PROVIDER_DATE),
  updatedAt: new Date(PROVIDER_DATE),
  activatedAt: new Date(PROVIDER_DATE),
};

export const providerControl: AiProviderControlRead = {
  enabled: true,
  availability: "available",
  runtimeFailure: null,
  activeRevisionId: provider.id,
  profileCapabilities: AI_PROVIDER_PROFILE_CAPABILITIES.map(({ profile, roles }) => ({
    profile,
    roles: [...roles],
  })),
  active: provider,
  revisions: [provider],
};
