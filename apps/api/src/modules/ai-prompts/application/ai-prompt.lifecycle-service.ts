import { AiPromptBundleLifecycle } from "@prisma/client";
import type {
  AiPromptActivationInput,
  AiPromptDiscardInput,
  AiPromptOperationResult,
  AiPromptRestoreInput,
} from "@weeklyreport/shared";

import type { StoredAiPromptBundleRevision } from "../infrastructure/ai-prompt.repository.js";
import { REPORT_ASSISTANT_FEATURE_KEY } from "./ai-feature-prompt-catalog.js";
import { activateAiPromptRevision, type ActivationDependencies } from "./ai-prompt.activation.js";
import {
  AiPromptConfigurationError,
  AiPromptConflictError,
  AiPromptNotFoundError,
  featureFromCatalog,
} from "./ai-prompt.service-support.js";

const assertDiscardable = ({ lifecycle }: StoredAiPromptBundleRevision): void => {
  if (lifecycle !== AiPromptBundleLifecycle.draft && lifecycle !== AiPromptBundleLifecycle.failed) {
    throw new AiPromptConfigurationError(
      "Only draft or failed AI prompt attempts can be discarded",
    );
  }
};

export class AiPromptLifecycleService {
  constructor(private readonly dependencies: ActivationDependencies) {}

  async activate(
    input: AiPromptActivationInput,
    actorId: string,
  ): Promise<AiPromptOperationResult> {
    return activateAiPromptRevision(this.dependencies, input, {
      actorId,
      allowedLifecycle: [
        AiPromptBundleLifecycle.draft,
        AiPromptBundleLifecycle.validated,
        AiPromptBundleLifecycle.failed,
        AiPromptBundleLifecycle.active,
      ],
      operation: "activation",
    });
  }

  async restore(input: AiPromptRestoreInput, actorId: string): Promise<AiPromptOperationResult> {
    return activateAiPromptRevision(this.dependencies, input, {
      actorId,
      allowedLifecycle: [AiPromptBundleLifecycle.superseded],
      operation: "restore",
    });
  }

  async discard(
    input: AiPromptDiscardInput,
    actorId: string,
  ): Promise<{ featureKey: "lead-report-assistant"; revisionId: string; discarded: true }> {
    const { repository, catalog, audit, metrics } = this.dependencies;
    featureFromCatalog(catalog, input.featureKey);
    const revision = await this.requireRevision(input.featureKey, input.revisionId);
    assertDiscardable(revision);
    if (!(await repository.discardDisposable(input.featureKey, input.revisionId))) {
      throw new AiPromptConflictError("AI prompt attempt could not be discarded");
    }
    audit.record({
      event: "ai_prompt.discarded",
      actorId,
      featureKey: input.featureKey,
      revisionId: input.revisionId,
      contentHash: revision.effectiveContentHash,
      contractVersion: revision.coreContractVersion,
    });
    metrics.record({
      feature: REPORT_ASSISTANT_FEATURE_KEY,
      operation: "discard",
      outcome: "passed",
    });
    return {
      featureKey: REPORT_ASSISTANT_FEATURE_KEY,
      revisionId: input.revisionId,
      discarded: true as const,
    };
  }

  private async requireRevision(
    featureKey: string,
    revisionId: string,
  ): Promise<StoredAiPromptBundleRevision> {
    const revision = await this.dependencies.repository.getRevision(featureKey, revisionId);
    if (!revision) throw new AiPromptNotFoundError();
    return revision;
  }
}
