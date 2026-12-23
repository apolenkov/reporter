import { randomUUID } from "node:crypto";

import type { AiProviderConfigurationRead, AiProviderDraft } from "@weeklyreport/shared";

import { AI_PROVIDER_TEST_SUITE_VERSION } from "../infrastructure/ai-provider-test.queue.js";
import { saveAiProviderDraft } from "./ai-provider.draft-service.save.js";
import { executeAiProviderTest } from "./ai-provider.draft-service.test-execution.js";
import {
  AiProviderConfigurationError,
  type AiProviderServiceDependencies,
  requireRevision,
  safeRevision,
  toSharedProfile,
} from "./ai-provider/ai-provider.service-support.js";
import type { AiProviderExecutionClaim } from "./ai-provider/ai-provider.service-types.js";

export class AiProviderDraftService {
  constructor(private readonly dependencies: AiProviderServiceDependencies) {}

  save(input: AiProviderDraft, actorId: string): Promise<AiProviderConfigurationRead> {
    return saveAiProviderDraft(this.dependencies, input, actorId);
  }

  async test(revisionId: string, actorId: string): Promise<AiProviderConfigurationRead> {
    const revision = await requireRevision(this.dependencies, revisionId);
    const enqueuer = this.dependencies.testEnqueuer;
    if (!enqueuer) {
      throw new AiProviderConfigurationError("AI provider test queue is not wired");
    }
    const execution = await this.dependencies.repository.createOrReuseProviderExecution(
      revision.id,
      { testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION },
    );
    if (execution.created || execution.state === "queued") {
      await enqueuer.enqueue({
        traceId: randomUUID(),
        executionId: execution.id,
      });
      this.dependencies.audit.record({
        event: "ai_provider.test_queued",
        actorId,
        revisionId,
        profile: toSharedProfile(revision.generationProfile),
      });
    }
    const current = await requireRevision(this.dependencies, revisionId);
    return safeRevision(current, this.dependencies.codec);
  }

  executeTest(
    revisionId: string,
    actorId = "worker",
    executionClaim?: AiProviderExecutionClaim,
  ): Promise<AiProviderConfigurationRead> {
    return executeAiProviderTest(this.dependencies, revisionId, { actorId, executionClaim });
  }
}
