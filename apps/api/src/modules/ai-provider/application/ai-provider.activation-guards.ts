import type { AiProviderLifecycle } from "@prisma/client";

import { AI_PROVIDER_TEST_SUITE_VERSION } from "../infrastructure/ai-provider-test.queue.js";
import type { requireRevision } from "./ai-provider/ai-provider.service-support.js";
import {
  AiProviderConfigurationError,
  type AiProviderServiceDependencies,
  completeCapabilityResult,
  toSharedProfile,
} from "./ai-provider/ai-provider.service-support.js";

type ProviderRevision = Awaited<ReturnType<typeof requireRevision>>;
type PreparedProviderRevision = ProviderRevision &
  Readonly<{
    preparationSourceFingerprint: string;
    preparationSourceGeneration: bigint;
  }>;

// Correlation for the terminal activation_failed audit; present only after the
// matching activation_requested event has been recorded.
export type RequestedActivation = Readonly<{
  actorId: string;
  revisionId: string;
}>;

// The profile under activation and, once requested, its audit correlation.
type ActivationAttempt = Readonly<{
  profile: ReturnType<typeof toSharedProfile>;
  requested?: RequestedActivation | undefined;
}>;

type ActivationFailure = ActivationAttempt &
  Readonly<{
    errorClass?: new (message: string) => Error;
  }>;

export const requirePreparationEvidence = (
  dependencies: AiProviderServiceDependencies,
  revision: ProviderRevision,
  { profile, requested }: ActivationAttempt,
): PreparedProviderRevision => {
  if (
    typeof revision.preparationSourceFingerprint !== "string" ||
    revision.preparationSourceFingerprint.length === 0 ||
    typeof revision.preparationSourceGeneration !== "bigint" ||
    revision.preparationFinishedAt === null ||
    revision.preparationFailed !== 0 ||
    revision.preparationCompleted !== revision.preparationTotal
  ) {
    return failActivation(
      dependencies,
      "Semantic preparation evidence is incomplete; activation must be retried",
      { profile, requested },
    );
  }
  return revision as PreparedProviderRevision;
};

export const assertRevisionReady = (
  revision: ProviderRevision,
  allowedLifecycles: readonly AiProviderLifecycle[],
): void => {
  if (!allowedLifecycles.includes(revision.lifecycle)) {
    throw new AiProviderConfigurationError(
      "Only a validated AI provider revision can be activated",
    );
  }
  if (!completeCapabilityResult(revision.testResult)) {
    throw new AiProviderConfigurationError(
      "Current passing generation and embedding evidence is required",
    );
  }
  const execution = revision.latestExecution;
  const testSuiteVersion = execution?.testSuiteVersion;
  const state = execution?.state;
  const outcome = execution?.outcome;
  if (
    testSuiteVersion !== AI_PROVIDER_TEST_SUITE_VERSION ||
    state !== "completed" ||
    outcome !== "passed"
  ) {
    throw new AiProviderConfigurationError("A current composite capability execution is required");
  }
};

export const failActivation = (
  dependencies: AiProviderServiceDependencies,
  message: string,
  { profile, requested, errorClass = AiProviderConfigurationError }: ActivationFailure,
): never => {
  if (requested) {
    dependencies.audit.record({
      event: "ai_provider.activation_failed",
      actorId: requested.actorId,
      revisionId: requested.revisionId,
      profile,
    });
  }
  dependencies.metrics.recordActivation({ profile, result: "failed" });
  throw new errorClass(message);
};

export const requirePreparedRevision = async (
  dependencies: AiProviderServiceDependencies,
  revisionId: string,
  attempt: ActivationAttempt,
): Promise<PreparedProviderRevision> => {
  const revision = await dependencies.repository.getRevision(revisionId);
  if (!revision) {
    return failActivation(
      dependencies,
      "AI provider revision disappeared during activation",
      attempt,
    );
  }
  return requirePreparationEvidence(dependencies, revision, attempt);
};

export const verifyCurrentSourceFingerprint = async (
  dependencies: AiProviderServiceDependencies,
  revision: PreparedProviderRevision,
  { profile, requested }: ActivationAttempt,
): Promise<void> => {
  const preparation = dependencies.preparation;
  if (!preparation?.currentSourceFingerprint) return;
  const current = await preparation.currentSourceFingerprint(revision);
  if (current !== revision.preparationSourceFingerprint) {
    failActivation(
      dependencies,
      "Report sources changed after embedding preparation; activation must be retried",
      { profile, requested },
    );
  }
};

export const requireOutboundApproval = (
  dependencies: AiProviderServiceDependencies,
  actorId: string,
  revision: ProviderRevision,
): void => {
  if (dependencies.env.REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED) return;
  const profile = toSharedProfile(revision.generationProfile);
  dependencies.audit.record({
    event: "ai_provider.activation_blocked_outbound_approval",
    actorId,
    revisionId: revision.id,
    profile,
  });
  failActivation(
    dependencies,
    "Outbound report-data approval is required before AI provider activation",
    { profile },
  );
};
