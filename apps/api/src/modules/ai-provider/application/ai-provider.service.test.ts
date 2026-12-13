import { AiProviderLifecycle, AiProviderProfile } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger.js";
import { providerEndpointIdentity } from "../domain/provider-profile.js";
import type {
  AiProviderActivationReadiness,
  AiProviderConfigurationRepository,
  NewAiProviderRevision,
  StoredAiProviderControl,
  StoredAiProviderRevision,
} from "../infrastructure/ai-provider.repository.js";
import {
  activeId,
  codec,
  control,
  encrypted,
  env,
  now,
  passedResult,
  type RepositoryHarness,
  revision,
  revisionId,
} from "./ai-provider.service.fixtures.js";
import type { AiProviderCapabilityTester } from "./ai-provider.service.js";
import {
  AiProviderConfigurationError,
  AiProviderConfigurationService,
  AiProviderConflictError,
  AiProviderNotFoundError,
} from "./ai-provider.service.js";
import type { AiProviderPreparationCoordinator } from "./ai-provider.service-types.js";

const repositoryFor = (values: {
  control?: StoredAiProviderControl | null;
  draft?: StoredAiProviderRevision;
}): RepositoryHarness => {
  const draft = values.draft ?? revision(revisionId);
  return {
    getControl: vi
      .fn<() => Promise<StoredAiProviderControl | null>>()
      .mockResolvedValue(values.control ?? null),
    getRevision: vi
      .fn<(id: string) => Promise<StoredAiProviderRevision | null>>()
      .mockResolvedValue(draft),
    createDraft: vi
      .fn<(input: NewAiProviderRevision) => Promise<StoredAiProviderRevision>>()
      .mockResolvedValue(draft),
    setTestResult: vi
      .fn<AiProviderConfigurationRepository["setTestResult"]>()
      .mockResolvedValue(
        revision(draft.id, {
          ...draft,
          lifecycle: AiProviderLifecycle.validated,
          testResult: passedResult,
          testedAt: now,
        }),
      ),
    updateProgress: vi
      .fn<AiProviderConfigurationRepository["updateProgress"]>()
      .mockResolvedValue(draft),
    activateRevision: vi
      .fn<
        (
          id: string,
          at: Date,
          readiness: AiProviderActivationReadiness,
        ) => Promise<boolean>
      >()
      .mockResolvedValue(true),
    disable: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    discardDisposable: vi
      .fn<(id: string) => Promise<boolean>>()
      .mockResolvedValue(true),
  };
};

const tester: AiProviderCapabilityTester = {
  test: vi.fn().mockResolvedValue({
    result: passedResult,
    embeddingDimensions: 1024,
  }),
};

describe("AiProviderConfigurationService", () => {
  it("discards a failed revision and records only safe metadata", async () => {
    const events: Record<string, unknown>[] = [];
    const repository = repositoryFor({
      draft: revision(revisionId, { lifecycle: AiProviderLifecycle.failed }),
    });
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      tester,
      undefined,
      {
        ...createNullLogger(),
        info: (_message, event) => events.push({ ...event }),
      },
    );

    await expect(service.discard(revisionId, "admin-1")).resolves.toEqual({
      discarded: true,
    });
    expect(repository.discardDisposable).toHaveBeenCalledWith(revisionId);
    expect(events).toContainEqual(
      expect.objectContaining({
        event: "ai_provider.discarded",
        actorId: "admin-1",
        revisionId,
      }),
    );
    expect(JSON.stringify(events)).not.toContain("secret-provider-key");
  });

  it("refuses to discard a protected revision", async () => {
    const repository = repositoryFor({
      draft: revision(revisionId, {
        lifecycle: AiProviderLifecycle.superseded,
      }),
    });
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      tester,
    );

    await expect(service.discard(revisionId, "admin-1")).rejects.toBeInstanceOf(
      AiProviderConfigurationError,
    );
    expect(repository.discardDisposable).not.toHaveBeenCalled();
  });

  it("reports a missing revision without attempting a delete", async () => {
    const repository = repositoryFor({});
    repository.getRevision.mockResolvedValue(null);
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      tester,
    );

    await expect(service.discard(revisionId, "admin-1")).rejects.toBeInstanceOf(
      AiProviderNotFoundError,
    );
    expect(repository.discardDisposable).not.toHaveBeenCalled();
  });

  it("reports a controlled failure when the lifecycle changes before delete", async () => {
    const repository = repositoryFor({});
    repository.discardDisposable.mockResolvedValue(false);
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      tester,
    );

    await expect(service.discard(revisionId, "admin-1")).rejects.toThrow(
      "AI provider attempt could not be discarded",
    );
  });

  it("returns availability without exposing configuration metadata", async () => {
    const repository = repositoryFor({ control: null });
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      tester,
    );

    await expect(service.availability()).resolves.toEqual({
      availability: "not_configured",
    });
  });

  it("reports AI unavailable when runtime outbound approval is withdrawn", async () => {
    const repository = repositoryFor({
      control: control(
        revision(revisionId, { lifecycle: AiProviderLifecycle.active }),
      ),
    });
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      { ...env, REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED: false },
      tester,
    );

    await expect(service.availability()).resolves.toEqual({
      availability: "not_configured",
    });
    expect(repository.getControl).not.toHaveBeenCalled();
  });

  it("stores a draft with encrypted credentials and emits only safe audit fields", async () => {
    const events: Record<string, unknown>[] = [];
    const repository = repositoryFor({ draft: revision(revisionId) });
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      tester,
      undefined,
      {
        ...createNullLogger(),
        info: (_message, event) => events.push({ ...event }),
      },
    );

    const result = await service.save(
      {
        generation: {
          profile: "mistral",
          plannerModel: "planner",
          answerModel: "answer",
          reasoningMode: "provider_default",
          credential: "secret-provider-key",
        },
        embeddings: { mode: "reuse_generation", model: "embed" },
      },
      "admin-1",
    );

    expect(result.generation.credentialConfigured).toBe(true);
    expect(result.generation.credentialMaskedSuffix).toContain("key");
    expect(JSON.stringify(events)).not.toContain("secret-provider-key");
    expect(JSON.stringify(events)).not.toContain(encrypted.ciphertext);
    const created = repository.createDraft.mock.calls[0]?.[0];
    expect(created?.generation.credential.ciphertext).not.toContain(
      "secret-provider-key",
    );
    expect(created?.embeddings.dimensions).toBeNull();
  });

  it("saves Groq generation with Jina embeddings without running capability probes", async () => {
    const repository = repositoryFor({ draft: revision(revisionId) });
    const capabilityTester: AiProviderCapabilityTester = {
      test: vi.fn().mockResolvedValue({
        result: passedResult,
        embeddingDimensions: 1024,
      }),
    };
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      {
        ...env,
        AI_PROVIDER_ALLOWED_ORIGINS: "https://api.groq.com,https://api.jina.ai",
      },
      capabilityTester,
    );

    await expect(
      service.save(
        {
          generation: {
            profile: "groq",
            plannerModel: "qwen/qwen3.6-27b",
            answerModel: "qwen/qwen3.6-27b",
            reasoningMode: "provider_default",
            credential: "generation-secret",
          },
          embeddings: {
            mode: "separate",
            profile: "jina",
            model: "jina-embeddings-v5-text-small",
            credential: "embedding-secret",
          },
        },
        "admin-1",
      ),
    ).resolves.toBeDefined();
    expect(repository.createDraft).toHaveBeenCalledOnce();
    expect(capabilityTester.test).not.toHaveBeenCalled();
  });

  it("retains credentials from an inactive base revision", async () => {
    const embeddingCredential = codec.encrypt("embedding-secret", {
      revisionId,
      role: "embeddings",
    });
    const source = revision(revisionId, {
      generationProfile: AiProviderProfile.groq,
      generationBaseUrl: "https://api.groq.com/openai/v1",
      generationEndpointIdentity: providerEndpointIdentity(
        "groq",
        "https://api.groq.com/openai/v1",
      ),
      plannerModel: "qwen/qwen3.6-27b",
      answerModel: "qwen/qwen3.6-27b",
      embeddingMode: "separate",
      embeddingProfile: AiProviderProfile.jina,
      embeddingBaseUrl: "https://api.jina.ai/v1",
      embeddingEndpointIdentity: providerEndpointIdentity(
        "jina",
        "https://api.jina.ai/v1",
      ),
      embeddingCredentialCiphertext: embeddingCredential.ciphertext,
      embeddingCredentialNonce: embeddingCredential.nonce,
      embeddingCredentialTag: embeddingCredential.tag,
      embeddingCredentialKeyVersion: embeddingCredential.keyVersion,
      embeddingCredentialMaskedSuffix: embeddingCredential.maskedSuffix,
    });
    const repository = repositoryFor({ draft: source, control: null });
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      {
        ...env,
        AI_PROVIDER_ALLOWED_ORIGINS: "https://api.groq.com,https://api.jina.ai",
      },
      tester,
    );

    await service.save(
      {
        baseRevisionId: revisionId,
        generation: {
          profile: "groq",
          plannerModel: "qwen/qwen3.6-27b",
          answerModel: "qwen/qwen3.6-27b",
          reasoningMode: "provider_default",
        },
        embeddings: {
          mode: "separate",
          profile: "jina",
          model: "jina-embeddings-v5-text-small",
        },
      },
      "admin-1",
    );

    const created = repository.createDraft.mock.calls[0]?.[0];
    expect(created).toBeDefined();
    if (!created) throw new Error("Expected a created provider draft");
    expect(
      codec.decrypt(created.generation.credential, {
        revisionId: created.id,
        role: "generation",
      }),
    ).toBe("secret-provider-key");
    if (created.embeddings.mode !== "separate") {
      throw new Error("Expected a separate embeddings connection");
    }
    expect(
      codec.decrypt(created.embeddings.credential, {
        revisionId: created.id,
        role: "embeddings",
      }),
    ).toBe("embedding-secret");
  });

  it("persists the embedding dimensions measured by the capability probe", async () => {
    const repository = repositoryFor({ draft: revision(revisionId) });
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      tester,
    );

    await service.executeTest(revisionId);

    const recorded = repository.setTestResult.mock.lastCall?.[0];
    expect(repository.setTestResult).toHaveBeenCalledWith({
      id: revisionId,
      result: passedResult,
      status: "passed",
      embeddingDimensions: 1024,
      testedAt: recorded?.testedAt,
      currentLifecycle: AiProviderLifecycle.draft,
      generationCompatibilityIdentity:
        recorded?.generationCompatibilityIdentity,
      embeddingScopeIdentity: recorded?.embeddingScopeIdentity,
      compositeTestIdentity: recorded?.compositeTestIdentity,
    });
    expect(recorded?.testedAt).toBeInstanceOf(Date);
    expect(recorded?.generationCompatibilityIdentity).toBeTypeOf("string");
    expect(recorded?.embeddingScopeIdentity).toBeTypeOf("string");
    expect(recorded?.compositeTestIdentity).toBeTypeOf("string");
  });

  it("keeps an active revision active when its capability retest passes", async () => {
    const active = revision(activeId, {
      lifecycle: AiProviderLifecycle.active,
    });
    const repository = repositoryFor({
      control: control(active),
      draft: active,
    });
    repository.getRevision.mockResolvedValue(active);
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      tester,
    );

    await service.executeTest(activeId);

    const recorded = repository.setTestResult.mock.lastCall?.[0];
    expect(repository.setTestResult).toHaveBeenCalledWith({
      id: activeId,
      result: passedResult,
      status: "passed",
      embeddingDimensions: 1024,
      testedAt: recorded?.testedAt,
      currentLifecycle: AiProviderLifecycle.active,
      generationCompatibilityIdentity:
        recorded?.generationCompatibilityIdentity,
      embeddingScopeIdentity: recorded?.embeddingScopeIdentity,
      compositeTestIdentity: recorded?.compositeTestIdentity,
    });
    expect(recorded?.testedAt).toBeInstanceOf(Date);
    expect(recorded?.generationCompatibilityIdentity).toBeTypeOf("string");
    expect(recorded?.embeddingScopeIdentity).toBeTypeOf("string");
    expect(recorded?.compositeTestIdentity).toBeTypeOf("string");
  });

  it("keeps an active revision active when its capability retest fails", async () => {
    const active = revision(activeId, {
      lifecycle: AiProviderLifecycle.active,
    });
    const repository = repositoryFor({
      control: control(active),
      draft: active,
    });
    repository.getRevision.mockResolvedValue(active);
    const failedTester: AiProviderCapabilityTester = {
      test: vi.fn().mockResolvedValue({
        result: {
          status: "failed",
          generation: {
            status: "failed",
            capabilities: [
              {
                capability: "planner_tool_call",
                status: "failed",
                failureCode: "tool_use_failed",
              },
            ],
          },
          embeddings: { status: "passed", capabilities: [] },
          testedAt: now.toISOString(),
        },
        embeddingDimensions: null,
      }),
    };
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      failedTester,
    );

    await service.executeTest(activeId);

    const recorded = repository.setTestResult.mock.lastCall?.[0];
    expect(repository.setTestResult).toHaveBeenCalledWith({
      id: activeId,
      result: recorded?.result,
      status: "failed",
      embeddingDimensions: null,
      testedAt: recorded?.testedAt,
      currentLifecycle: AiProviderLifecycle.active,
      generationCompatibilityIdentity:
        recorded?.generationCompatibilityIdentity,
      embeddingScopeIdentity: recorded?.embeddingScopeIdentity,
      compositeTestIdentity: recorded?.compositeTestIdentity,
    });
    expect(recorded?.result).toMatchObject({ status: "failed" });
    expect(recorded?.testedAt).toBeInstanceOf(Date);
    expect(recorded?.generationCompatibilityIdentity).toBeTypeOf("string");
    expect(recorded?.embeddingScopeIdentity).toBeTypeOf("string");
    expect(recorded?.compositeTestIdentity).toBeTypeOf("string");
  });

  it("rejects a lost preparation claim without calling inference or activation", async () => {
    const candidate = revision(revisionId, {
      lifecycle: AiProviderLifecycle.validated,
    });
    const repository = repositoryFor({ draft: candidate });
    repository.updateProgress.mockResolvedValue(null);
    const prepare = vi.fn<AiProviderPreparationCoordinator["prepare"]>();
    const service = new AiProviderConfigurationService(
      repository as unknown as AiProviderConfigurationRepository,
      codec,
      env,
      tester,
      { prepare },
    );
    await expect(
      service.activate(revisionId, "admin-1"),
    ).rejects.toBeInstanceOf(AiProviderConflictError);
    expect(prepare).not.toHaveBeenCalled();
    expect(repository.activateRevision).not.toHaveBeenCalled();
  });
});
