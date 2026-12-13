import { AiProviderLifecycle } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../lib/logger.js";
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
} from "./ai-provider.service.js";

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
  const auditFailureScenarios = [
    {
      name: "embedding preparation is not configured",
      expectedError: "Embedding preparation is not configured",
      expectedErrorClass: AiProviderConfigurationError,
      configure: (
        repository: RepositoryHarness,
        candidate: StoredAiProviderRevision,
      ) => {
        repository.getRevision.mockResolvedValue(candidate);
        return undefined;
      },
      activation: "not-called" as const,
    },
    {
      name: "preparation evidence is incomplete",
      expectedError: "Semantic preparation evidence is incomplete",
      expectedErrorClass: AiProviderConfigurationError,
      configure: (
        repository: RepositoryHarness,
        candidate: StoredAiProviderRevision,
      ) => {
        repository.getRevision.mockResolvedValue(candidate);
        return {
          prepare: vi.fn().mockResolvedValue({
            completed: 10,
            total: 10,
            failed: 0,
            elapsedMs: 20,
          }),
        };
      },
      activation: "not-called" as const,
    },
    {
      name: "the revision disappears mid-activation",
      expectedError: "AI provider revision disappeared during activation",
      expectedErrorClass: AiProviderConfigurationError,
      configure: (
        repository: RepositoryHarness,
        candidate: StoredAiProviderRevision,
        operation: "activate" | "restore",
      ) => {
        const readsBeforeRevalidation = operation === "restore" ? 2 : 1;
        let reads = 0;
        repository.getRevision.mockImplementation(() => {
          reads += 1;
          return Promise.resolve(
            reads <= readsBeforeRevalidation ? candidate : null,
          );
        });
        return {
          prepare: vi.fn().mockResolvedValue({
            completed: 10,
            total: 10,
            failed: 0,
            elapsedMs: 20,
          }),
        };
      },
      activation: "not-called" as const,
    },
    {
      name: "sources change after preparation",
      expectedError: "Report sources changed after embedding preparation",
      expectedErrorClass: AiProviderConfigurationError,
      configure: (
        repository: RepositoryHarness,
        candidate: StoredAiProviderRevision,
      ) => {
        const prepared = revision(revisionId, {
          ...candidate,
          preparationCompleted: 10,
          preparationTotal: 10,
          preparationFailed: 0,
          preparationFinishedAt: now,
          preparationSourceFingerprint: "prepared-source",
          preparationSourceGeneration: 3n,
        });
        repository.getRevision
          .mockResolvedValueOnce(candidate)
          .mockResolvedValue(prepared);
        return {
          prepare: vi.fn().mockResolvedValue({
            completed: 10,
            total: 10,
            failed: 0,
            elapsedMs: 20,
          }),
          currentSourceFingerprint: vi.fn().mockResolvedValue("changed-source"),
        };
      },
      activation: "not-called" as const,
    },
    {
      name: "activation loses a lifecycle race",
      expectedError: "AI provider activation lost a lifecycle race",
      expectedErrorClass: AiProviderConflictError,
      configure: (
        repository: RepositoryHarness,
        candidate: StoredAiProviderRevision,
      ) => {
        const prepared = revision(revisionId, {
          ...candidate,
          preparationCompleted: 10,
          preparationTotal: 10,
          preparationFailed: 0,
          preparationFinishedAt: now,
          preparationSourceFingerprint: "prepared-source",
          preparationSourceGeneration: 3n,
        });
        repository.getRevision
          .mockResolvedValueOnce(candidate)
          .mockResolvedValue(prepared);
        repository.activateRevision.mockResolvedValue(false);
        return {
          prepare: vi.fn().mockResolvedValue({
            completed: 10,
            total: 10,
            failed: 0,
            elapsedMs: 20,
          }),
          currentSourceFingerprint: vi
            .fn()
            .mockResolvedValue("prepared-source"),
        };
      },
      activation: "called" as const,
    },
  ] as const;

  const auditFailureCases = auditFailureScenarios.flatMap((scenario) =>
    (["activate", "restore"] as const).map((operation) => ({
      ...scenario,
      operation,
    })),
  );

  it.each(auditFailureCases)(
    "$operation audits $name with a terminal failure event",
    async ({
      operation,
      configure,
      expectedError,
      expectedErrorClass,
      activation,
    }) => {
      const events: Record<string, unknown>[] = [];
      const active = revision(activeId, {
        lifecycle: AiProviderLifecycle.active,
      });
      const candidate = revision(revisionId, {
        lifecycle: AiProviderLifecycle.validated,
        embeddingModel: "new-embed",
      });
      const repository = repositoryFor({
        control: control(active),
        draft: candidate,
      });
      const preparation = configure(repository, candidate, operation);
      const service = new AiProviderConfigurationService(
        repository as never,
        codec,
        env,
        tester,
        preparation,
        {
          ...createNullLogger(),
          info: (_message, event) => events.push({ ...event }),
        },
      );

      const attempt = service[operation](revisionId, "admin-1");
      await expect(attempt).rejects.toThrow(expectedError);
      await expect(attempt).rejects.toThrow(expectedErrorClass);

      expect(events).toEqual([
        {
          event: "ai_provider.activation_requested",
          actorId: "admin-1",
          revisionId,
          profile: "mistral",
        },
        {
          event: "ai_provider.activation_failed",
          actorId: "admin-1",
          revisionId,
          profile: "mistral",
        },
      ]);
      if (activation === "called") {
        expect(repository.activateRevision).toHaveBeenCalledOnce();
      } else {
        expect(repository.activateRevision).not.toHaveBeenCalled();
      }
    },
  );

  it.each(["activate", "restore"] as const)(
    "%s reuses current readiness without preparing embeddings",
    async (operation) => {
      const events: Record<string, unknown>[] = [];
      const preparedAt = new Date("2026-08-14T06:18:05.000Z");
      const active = revision(activeId, {
        lifecycle: AiProviderLifecycle.active,
        preparationCompleted: 120,
        preparationTotal: 120,
        preparationFailed: 0,
        preparationStartedAt: new Date("2026-08-14T06:18:03.000Z"),
        preparationFinishedAt: preparedAt,
        preparationElapsedMs: 2000,
        preparationSourceFingerprint: "current-source",
        preparationSourceGeneration: 7n,
      });
      const candidate = revision(revisionId, {
        lifecycle: AiProviderLifecycle.validated,
        plannerModel: "new-planner",
        embeddingScopeIdentity: active.embeddingScopeIdentity,
      });
      const repository = repositoryFor({
        control: control(active),
        draft: candidate,
      });
      repository.getRevision.mockResolvedValue(candidate);
      const preparation = {
        prepare: vi.fn(),
        currentSourceFingerprint: vi
          .fn()
          .mockRejectedValue(new Error("must not inspect current sources")),
      };
      const service = new AiProviderConfigurationService(
        repository as never,
        codec,
        env,
        tester,
        preparation,
        {
          ...createNullLogger(),
          info: (_message, event) => events.push({ ...event }),
        },
      );

      await expect(
        service[operation](revisionId, "admin-1"),
      ).resolves.toBeDefined();
      expect(events.map((event) => event.event)).toEqual([
        "ai_provider.activation_requested",
        "ai_provider.activation_succeeded",
        ...(operation === "restore" ? ["ai_provider.restored"] : []),
      ]);
      expect(preparation.prepare).not.toHaveBeenCalled();
      expect(preparation.currentSourceFingerprint).not.toHaveBeenCalled();
      expect(repository.updateProgress).not.toHaveBeenCalled();
      expect(repository.activateRevision).toHaveBeenCalledWith(
        revisionId,
        expect.any(Date),
        {
          mode: "reuse_active_scope",
          activeRevisionId: activeId,
          sourceFingerprint: "current-source",
          sourceGeneration: 7n,
        },
      );
    },
  );

  it("resumes activation after embedding preparation completed", async () => {
    const candidate = revision(revisionId, {
      lifecycle: AiProviderLifecycle.preparing,
      preparationCompleted: 120,
      preparationTotal: 120,
      preparationFailed: 0,
      preparationStartedAt: new Date("2026-08-14T06:18:03.000Z"),
      preparationFinishedAt: new Date("2026-08-14T06:18:05.000Z"),
      preparationSourceFingerprint: "source-fingerprint",
      preparationSourceGeneration: 0n,
    });
    const repository = repositoryFor({ control: null, draft: candidate });
    repository.getRevision.mockResolvedValue(candidate);
    const preparation = {
      prepare: vi.fn().mockResolvedValue({
        completed: 120,
        total: 120,
        failed: 0,
        elapsedMs: 2000,
      }),
    };
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      tester,
      preparation,
    );

    await expect(
      service.activate(revisionId, "admin-1"),
    ).resolves.toBeDefined();
    expect(preparation.prepare).not.toHaveBeenCalled();
    expect(repository.activateRevision).toHaveBeenCalledWith(
      revisionId,
      expect.any(Date),
      {
        mode: "prepared",
        sourceFingerprint: "source-fingerprint",
        sourceGeneration: 0n,
      },
    );
  });

  it("re-prepares instead of failing forever when sources changed after preparation", async () => {
    const candidate = revision(revisionId, {
      lifecycle: AiProviderLifecycle.preparing,
      preparationCompleted: 120,
      preparationTotal: 120,
      preparationFailed: 0,
      preparationStartedAt: new Date("2026-08-14T06:18:03.000Z"),
      preparationFinishedAt: new Date("2026-08-14T06:18:05.000Z"),
      preparationSourceFingerprint: "prepared-source",
      preparationSourceGeneration: 0n,
    });
    const repository = repositoryFor({ control: null, draft: candidate });
    repository.getRevision.mockResolvedValue(candidate);
    const preparation = {
      prepare: vi.fn().mockResolvedValue({
        completed: 120,
        total: 120,
        failed: 0,
        elapsedMs: 2000,
      }),
      // Stale on the freshness probe, current again after re-preparation.
      currentSourceFingerprint: vi
        .fn()
        .mockResolvedValueOnce("changed-source")
        .mockResolvedValue("prepared-source"),
    };
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      tester,
      preparation,
    );

    await expect(
      service.activate(revisionId, "admin-1"),
    ).resolves.toBeDefined();
    expect(preparation.prepare).toHaveBeenCalledOnce();
    expect(repository.activateRevision).toHaveBeenCalledOnce();
  });
});
