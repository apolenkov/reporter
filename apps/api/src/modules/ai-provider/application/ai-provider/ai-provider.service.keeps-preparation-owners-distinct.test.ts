import { AiProviderLifecycle } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";

import { createNullLogger } from "../../../../lib/logger/logger.js";
import type {
  AiProviderActivationReadiness,
  AiProviderConfigurationRepository,
  NewAiProviderRevision,
  StoredAiProviderControl,
  StoredAiProviderRevision,
} from "../../infrastructure/ai-provider/ai-provider.repository.js";
import { AiProviderActivationPreparation } from "../ai-provider.activation-preparation.js";
import { AiProviderReadService } from "../ai-provider.read-service.js";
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
} from "./ai-provider.service.js";
import { NOOP_METRICS, resolveProfileFromRevision } from "./ai-provider.service-support.js";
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
    setTestResult: vi.fn<AiProviderConfigurationRepository["setTestResult"]>().mockResolvedValue(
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
      .fn<(id: string, at: Date, readiness: AiProviderActivationReadiness) => Promise<boolean>>()
      .mockResolvedValue(true),
    disable: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
    discardDisposable: vi.fn<(id: string) => Promise<boolean>>().mockResolvedValue(true),
  };
};

const tester: AiProviderCapabilityTester = {
  test: vi.fn().mockResolvedValue({
    result: passedResult,
    embeddingDimensions: 1024,
  }),
};

describe("AiProviderConfigurationService", () => {
  it("keeps preparation owners distinct when retries share a frozen clock", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    try {
      const candidate = revision(revisionId, {
        lifecycle: AiProviderLifecycle.validated,
        preparationStartedAt: now,
      });
      const repository = repositoryFor({ draft: candidate });
      // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
      repository.updateProgress.mockImplementation((_id, progress) =>
        Promise.resolve(
          revision(revisionId, {
            lifecycle: AiProviderLifecycle.preparing,
            preparationStartedAt: progress.startedAt,
          }),
        ),
      );
      const dependencies = {
        repository: repository as unknown as AiProviderConfigurationRepository,
        codec,
        env,
        metrics: NOOP_METRICS,
        audit: { record: () => undefined },
      };
      const state = new AiProviderActivationPreparation(
        dependencies,
        new AiProviderReadService(dependencies),
      );
      const first = await state.start(candidate, resolveProfileFromRevision(candidate));
      const second = await state.start(first, resolveProfileFromRevision(first));
      expect(first.preparationStartedAt?.getTime()).toBe(now.getTime() + 1);
      expect(second.preparationStartedAt?.getTime()).toBe(now.getTime() + 2);
      await state.complete(revisionId, resolveProfileFromRevision(second), {
        result: {
          completed: 1,
          total: 1,
          failed: 0,
          elapsedMs: -1,
        },
        startedAt: second.preparationStartedAt,
      });
      const complete = repository.updateProgress.mock.lastCall?.[1];
      expect(complete?.finishedAt?.getTime()).toBe(now.getTime() + 2);
      expect(complete?.elapsedMs).toBe(0);
      const requested = { revisionId, actorId: "admin-1" };
      await state.fail(requested, resolveProfileFromRevision(second), {
        result: { completed: 0, total: 1, failed: 1, elapsedMs: -1 },
        startedAt: second.preparationStartedAt ?? now,
        cause: "preparation_exception",
      });
      const failed = repository.updateProgress.mock.lastCall?.[1];
      expect(failed?.finishedAt?.getTime()).toBe(now.getTime() + 2);
      expect(failed?.elapsedMs).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("rejects embedding-scope activation when preparation is unavailable", async () => {
    const active = revision(activeId, {
      lifecycle: AiProviderLifecycle.active,
      embeddingModel: "old-embed",
    });
    const candidate = revision(revisionId, {
      lifecycle: AiProviderLifecycle.validated,
      embeddingModel: "new-embed",
    });
    const repository = repositoryFor({
      control: control(active),
      draft: candidate,
    });
    repository.getRevision.mockResolvedValue(candidate);
    const service = new AiProviderConfigurationService(repository as never, codec, env, tester);

    await expect(service.activate(revisionId, "admin-1")).rejects.toBeInstanceOf(
      AiProviderConfigurationError,
    );
    expect(repository.activateRevision).not.toHaveBeenCalled();
  });

  it("blocks activation when outbound report-data approval is absent", async () => {
    const candidate = revision(revisionId, {
      lifecycle: AiProviderLifecycle.validated,
    });
    const repository = repositoryFor({ draft: candidate });
    repository.getRevision.mockResolvedValue(candidate);
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      { ...env, REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED: false },
      tester,
    );

    await expect(service.activate(revisionId, "admin-1")).rejects.toThrow(
      "Outbound report-data approval is required",
    );
    expect(repository.getControl).not.toHaveBeenCalled();
    expect(repository.activateRevision).not.toHaveBeenCalled();
  });

  it("activates without prompt compatibility checks", async () => {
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
    repository.getRevision.mockResolvedValueOnce(candidate).mockResolvedValue(
      revision(revisionId, {
        ...candidate,
        lifecycle: AiProviderLifecycle.preparing,
        preparationCompleted: 0,
        preparationTotal: 0,
        preparationFailed: 0,
        preparationFinishedAt: now,
        preparationSourceFingerprint: "source-fingerprint",
        preparationSourceGeneration: 0n,
      }),
    );
    const preparation = {
      prepare: vi.fn().mockResolvedValue({
        completed: 0,
        total: 0,
        failed: 0,
        elapsedMs: 0,
        sourceFingerprint: "source-fingerprint",
        sourceGeneration: 0n,
      }),
    };
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      tester,
      preparation,
    );

    await expect(service.activate(revisionId, "admin-1")).resolves.toBeDefined();
    expect(preparation.prepare).toHaveBeenCalledOnce();
    expect(repository.activateRevision).toHaveBeenCalledOnce();
  });

  it("uses the passing capability result as activation evidence", async () => {
    const candidate = revision(revisionId, {
      lifecycle: AiProviderLifecycle.validated,
    });
    const repository = repositoryFor({ draft: candidate });
    repository.getRevision.mockResolvedValueOnce(candidate).mockResolvedValue(
      revision(revisionId, {
        ...candidate,
        lifecycle: AiProviderLifecycle.preparing,
        preparationCompleted: 0,
        preparationTotal: 0,
        preparationFailed: 0,
        preparationFinishedAt: now,
        preparationSourceFingerprint: "source-fingerprint",
        preparationSourceGeneration: 0n,
      }),
    );
    const preparation = {
      prepare: vi.fn().mockResolvedValue({
        completed: 0,
        total: 0,
        failed: 0,
        elapsedMs: 0,
        sourceFingerprint: "source-fingerprint",
        sourceGeneration: 0n,
      }),
    };
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      tester,
      preparation,
    );

    await expect(service.activate(revisionId, "admin-1")).resolves.toBeDefined();
    expect(preparation.prepare).toHaveBeenCalledOnce();
    expect(repository.activateRevision).toHaveBeenCalledOnce();
  });

  it.each(["activate", "restore"] as const)(
    "%s keeps the old active pointer when preparation reports failed vectors",
    async (operation) => {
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
      repository.getRevision.mockResolvedValue(candidate);
      repository.updateProgress
        .mockResolvedValueOnce(
          revision(revisionId, {
            ...candidate,
            lifecycle: AiProviderLifecycle.preparing,
          }),
        )
        .mockResolvedValueOnce(
          revision(revisionId, {
            ...candidate,
            lifecycle: AiProviderLifecycle.failed,
            preparationTotal: 2,
            preparationFailed: 1,
          }),
        );
      const preparation = {
        prepare: vi.fn().mockResolvedValue({
          completed: 1,
          total: 2,
          failed: 1,
          elapsedMs: 20,
        }),
      };
      const service = new AiProviderConfigurationService(
        repository as never,
        codec,
        env,
        tester,
        preparation,
        {
          ...createNullLogger(),
          // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
          info: (_message, event) => events.push({ ...event }),
        },
      );

      const result = await service[operation](revisionId, "admin-1");

      expect(events.map((event) => event.event)).toEqual([
        "ai_provider.activation_requested",
        "ai_provider.activation_failed",
      ]);
      expect(result.activeRevisionId).toBe(activeId);
      expect(repository.activateRevision).not.toHaveBeenCalled();
      expect(repository.updateProgress).toHaveBeenLastCalledWith(
        revisionId,
        expect.objectContaining({ lifecycle: AiProviderLifecycle.failed }),
      );
    },
  );

  it.each([
    ["activate", 6],
    ["restore", 6],
    ["activate", 0],
    ["restore", 0],
  ] as const)(
    "%s persists observed preparation counters when preparation rejects after progress (failed=%s)",
    async (operation, failed) => {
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
      repository.getRevision.mockResolvedValue(candidate);
      const preparation = {
        prepare: vi
          .fn<AiProviderPreparationCoordinator["prepare"]>()
          // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
          .mockImplementation(async (_prepared, _previous, onProgress) => {
            await onProgress?.({
              completed: 4,
              total: 10,
              failed,
              elapsedMs: 20,
            });
            throw new Error("queue unavailable");
          }),
      };
      const service = new AiProviderConfigurationService(
        repository as never,
        codec,
        env,
        tester,
        preparation,
        {
          ...createNullLogger(),
          // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
          info: (_message, event) => events.push({ ...event }),
        },
      );

      const result = await service[operation](revisionId, "admin-1");

      expect(events.map((event) => event.event)).toEqual([
        "ai_provider.activation_requested",
        "ai_provider.activation_failed",
      ]);
      expect(result.activeRevisionId).toBe(activeId);
      expect(repository.activateRevision).not.toHaveBeenCalled();
      expect(repository.updateProgress).toHaveBeenLastCalledWith(
        revisionId,
        expect.objectContaining({
          completed: 4,
          total: 10,
          failed,
          lifecycle: AiProviderLifecycle.failed,
        }),
      );
    },
  );

  const namedSecretError = Object.assign(new Error("hidden"), {
    name: "https://secret-name-marker.example",
  });
  it.each([
    ["an Error with a secret message", new Error("secret-message-marker")],
    ["an Error with a secret name", namedSecretError],
    ["a thrown string", "secret-string-marker"],
  ] as const)(
    "records only the closed preparation_exception code when preparation throws %s",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    async (_label, thrown) => {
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
      repository.getRevision.mockResolvedValue(candidate);
      const preparation = {
        prepare: vi.fn<AiProviderPreparationCoordinator["prepare"]>().mockRejectedValue(thrown),
      };
      const service = new AiProviderConfigurationService(
        repository as never,
        codec,
        env,
        tester,
        preparation,
        {
          ...createNullLogger(),
          // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
          info: (_message, event) => events.push({ ...event }),
        },
      );

      await service.activate(revisionId, "admin-1");

      expect(events).toContainEqual(
        expect.objectContaining({
          event: "ai_provider.activation_failed",
          cause: "preparation_exception",
        }),
      );
      expect(JSON.stringify(events)).not.toMatch(/marker/);
    },
  );

  it("records the closed preparation_incomplete code when preparation reports failed vectors without throwing", async () => {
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
    repository.getRevision.mockResolvedValue(candidate);
    const preparation = {
      prepare: vi.fn().mockResolvedValue({
        completed: 1,
        total: 2,
        failed: 1,
        elapsedMs: 20,
      }),
    };
    const service = new AiProviderConfigurationService(
      repository as never,
      codec,
      env,
      tester,
      preparation,
      {
        ...createNullLogger(),
        // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
        info: (_message, event) => events.push({ ...event }),
      },
    );

    await service.activate(revisionId, "admin-1");

    expect(events).toContainEqual(
      expect.objectContaining({
        event: "ai_provider.activation_failed",
        cause: "preparation_incomplete",
      }),
    );
  });
});
