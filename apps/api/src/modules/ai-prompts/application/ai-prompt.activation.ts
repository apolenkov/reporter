import type { AiPromptBundleLifecycle } from "@prisma/client";
import type { AiPromptActivationInput, AiPromptOperationResult } from "@weeklyreport/shared";

import type {
  AiPromptRepository,
  StoredAiPromptBundleRevision,
} from "../infrastructure/ai-prompt.repository.js";
import {
  type AiFeaturePromptCatalog,
  type AiFeaturePromptCatalogEntry,
  REPORT_ASSISTANT_FEATURE_KEY,
} from "./ai-feature-prompt-catalog.js";
import {
  AiPromptConfigurationError,
  AiPromptConflictError,
  AiPromptNotFoundError,
  type AiPromptTelemetry,
  composedFromRevision,
  featureFromCatalog,
} from "./ai-prompt.service-support.js";

export type ActivationDependencies = AiPromptTelemetry &
  Readonly<{
    repository: AiPromptRepository;
    catalog: AiFeaturePromptCatalog;
  }>;

type ActivationRequest = Readonly<{
  actorId: string;
  allowedLifecycle: readonly AiPromptBundleLifecycle[];
  operation: "activation" | "restore";
}>;

const requireRevision = async (
  repository: AiPromptRepository,
  featureKey: string,
  revisionId: string,
): Promise<StoredAiPromptBundleRevision> => {
  const revision = await repository.getRevision(featureKey, revisionId);
  if (!revision) throw new AiPromptNotFoundError();
  return revision;
};

// The stored revision must still compose under the current serving contract.
const requireActivatableRevision = async (
  dependencies: ActivationDependencies,
  input: AiPromptActivationInput,
): Promise<{ entry: AiFeaturePromptCatalogEntry; revision: StoredAiPromptBundleRevision }> => {
  const entry = featureFromCatalog(dependencies.catalog, input.featureKey);
  const revision = await requireRevision(
    dependencies.repository,
    input.featureKey,
    input.revisionId,
  );
  if (revision.servingContractVersion !== entry.servingContractVersion) {
    throw new AiPromptConfigurationError(
      "This prompt revision belongs to a retired serving contract",
    );
  }
  composedFromRevision(entry, revision);
  return { entry, revision };
};

const recordActivation = (
  { audit, metrics }: AiPromptTelemetry,
  revision: StoredAiPromptBundleRevision,
  activation: Readonly<{
    actorId: string;
    featureKey: string;
    operation: "activation" | "restore";
  }>,
): void => {
  const { actorId, featureKey, operation } = activation;
  audit.record({
    event: operation === "restore" ? "ai_prompt.restored" : "ai_prompt.activated",
    actorId,
    featureKey,
    revisionId: revision.id,
    contentHash: revision.effectiveContentHash,
    contractVersion: revision.coreContractVersion,
  });
  metrics.record({
    feature: REPORT_ASSISTANT_FEATURE_KEY,
    operation,
    outcome: "passed",
  });
};

export const activateAiPromptRevision = async (
  dependencies: ActivationDependencies,
  input: AiPromptActivationInput,
  { actorId, allowedLifecycle, operation }: ActivationRequest,
): Promise<AiPromptOperationResult> => {
  const { entry, revision } = await requireActivatableRevision(dependencies, input);
  const activated = await dependencies.repository.activate(input.featureKey, revision.id, {
    allowedLifecycle,
    now: new Date(),
    contract: { servingContractVersion: entry.servingContractVersion },
  });
  if (!activated) {
    throw new AiPromptConflictError("Prompt activation lost a lifecycle race");
  }
  recordActivation(dependencies, revision, { actorId, featureKey: input.featureKey, operation });
  return {
    featureKey: REPORT_ASSISTANT_FEATURE_KEY,
    revisionId: revision.id,
    lifecycle: "active",
  };
};
