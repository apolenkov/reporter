import { AiProviderLifecycle, AiProviderProfile } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import type { PrismaService } from "../../../../infrastructure/prisma/prisma.service.js";
import { createNullLogger } from "../../../../lib/logger/logger.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
} from "../../../../test-utils/prisma-test-helper/prisma-test-helper.js";
import { AiProviderConfigurationService } from "../../application/ai-provider/ai-provider.service.js";
import type { AiProviderEnvironment } from "../../application/ai-provider/ai-provider.service-types.js";
import { AI_PROVIDER_TEST_SUITE_VERSION } from "../ai-provider-test.queue.js";
import { AiProviderConfigurationRepository } from "./ai-provider.repository.js";
import { AesGcmCredentialCodec } from "./credential-codec.js";

const prisma = createTestPrisma();
const repository = new AiProviderConfigurationRepository(prisma as unknown as PrismaService);
const discardEnvironment = {
  AI_PROVIDER_ALLOWED_ORIGINS: "https://api.mistral.ai",
  REPORT_ASSISTANT_OUTBOUND_DATA_APPROVED: false,
  REPORT_ASSISTANT_INPUT_VERSION: "report-assistant/v1",
} satisfies AiProviderEnvironment;
const discardCodec = new AesGcmCredentialCodec("a".repeat(64), 1);

const passingTestResult = {
  status: "passed",
  generation: {
    status: "passed",
    capabilities: [{ capability: "authentication", status: "passed" }],
  },
  embeddings: {
    status: "passed",
    capabilities: [{ capability: "batch_embeddings", status: "passed" }],
  },
  testedAt: "2026-08-11T00:00:00.000Z",
};

const revision = (
  id: string,
  lifecycle: AiProviderLifecycle,
  progress: Readonly<{
    completed?: number;
    total?: number;
    failed?: number;
  }> = {},
) =>
  prisma.aiProviderConfiguration.create({
    data: {
      id,
      generationProfile: AiProviderProfile.mistral,
      generationBaseUrl: "https://api.mistral.ai/v1",
      generationEndpointIdentity: "mistral:stable-endpoint",
      plannerModel: "planner",
      answerModel: "answer",
      embeddingModel: "embed",
      embeddingDimensions: 3,
      semanticInputVersion: "report-assistant/v1",
      reasoningMode: "provider_default",
      reasoningCustomValue: null,
      generationCredentialCiphertext: "ciphertext",
      generationCredentialNonce: "nonce",
      generationCredentialTag: "tag",
      generationCredentialKeyVersion: 1,
      generationCredentialMaskedSuffix: "••••abcd",
      embeddingMode: "reuse_generation",
      embeddingProfile: null,
      embeddingBaseUrl: null,
      embeddingEndpointIdentity: null,
      embeddingCredentialCiphertext: null,
      embeddingCredentialNonce: null,
      embeddingCredentialTag: null,
      embeddingCredentialKeyVersion: null,
      embeddingCredentialMaskedSuffix: null,
      generationCompatibilityIdentity: `generation-${id}`,
      embeddingScopeIdentity: `embedding-${id}`,
      compositeTestIdentity: `composite-${id}`,
      lifecycle,
      testResult: passingTestResult,
      testedAt: new Date("2026-08-11T00:00:00.000Z"),
      preparationCompleted: progress.completed ?? 0,
      preparationTotal: progress.total ?? 0,
      preparationFailed: progress.failed ?? 0,
      preparationStartedAt: new Date("2026-08-11T00:00:00.000Z"),
      preparationFinishedAt: new Date("2026-08-11T00:00:01.000Z"),
      preparationElapsedMs: 25,
      preparationSourceFingerprint: "prepared",
      preparationSourceGeneration: 0n,
    },
  });

const createControl = (activeConfigurationId: string | null, enabled: boolean) =>
  prisma.aiProviderControl.create({
    data: { id: "singleton", activeConfigurationId, enabled },
  });

const staleCallbackUpdate = (callback: "progress" | "complete" | "fail", startedAt: Date) => ({
  completed: 1,
  total: 1,
  failed: callback === "fail" ? 1 : 0,
  elapsedMs: 1,
  startedAt,
  finishedAt: callback === "progress" ? null : new Date(),
  ...(callback === "complete"
    ? {}
    : {
        lifecycle: callback === "fail" ? AiProviderLifecycle.failed : AiProviderLifecycle.preparing,
      }),
});

describe("AI provider control-plane database states", () => {
  beforeEach(async () => {
    await cleanDatabase();
    await prisma.semanticSourceState.create({ data: { id: "singleton" } });
  });

  afterAll(async () => {
    await disconnectTestPrisma();
  });

  it("claims at most one preparation from the same revision snapshot", async () => {
    const candidate = await revision(
      "a0000000-0000-4000-8000-000000000034",
      AiProviderLifecycle.validated,
    );
    if (!candidate.preparationStartedAt)
      throw new Error("Preparation fixture is missing its start timestamp");
    const progress = {
      completed: 0,
      total: 0,
      failed: 0,
      elapsedMs: 0,
      startedAt: new Date(candidate.preparationStartedAt.getTime() + 1),
      finishedAt: null,
      lifecycle: AiProviderLifecycle.preparing,
      expectedRevision: {
        updatedAt: candidate.updatedAt,
        lifecycle: candidate.lifecycle,
        preparationStartedAt: candidate.preparationStartedAt,
        preparationFinishedAt: candidate.preparationFinishedAt,
      },
    };
    const claims = await Promise.all([
      repository.updateProgress(candidate.id, progress),
      repository.updateProgress(candidate.id, progress),
    ]);
    expect(claims.filter((claim) => claim !== null)).toHaveLength(1);
    expect(await repository.getRevision(candidate.id)).toMatchObject({
      lifecycle: "preparing",
      preparationStartedAt: progress.startedAt,
    });
  });

  it.each(["progress", "complete", "fail"] as const)(
    "rejects an old owner's %s callback after a new preparation claim",
    async (callback) => {
      const candidate = await revision(
        "a0000000-0000-4000-8000-000000000035",
        AiProviderLifecycle.preparing,
      );
      const oldStartedAt = candidate.preparationStartedAt;
      if (!oldStartedAt) throw new Error("Preparation fixture is missing its start timestamp");
      await repository.updateProgress(candidate.id, {
        completed: 0,
        total: 0,
        failed: 0,
        elapsedMs: 0,
        startedAt: new Date(oldStartedAt.getTime() + 1),
        finishedAt: null,
        lifecycle: AiProviderLifecycle.preparing,
        expectedRevision: {
          updatedAt: candidate.updatedAt,
          lifecycle: candidate.lifecycle,
          preparationStartedAt: oldStartedAt,
          preparationFinishedAt: candidate.preparationFinishedAt,
        },
      });
      const owner = await repository.getRevision(candidate.id);
      expect(owner?.preparationStartedAt).not.toEqual(oldStartedAt);
      await expect(
        repository.updateProgress(candidate.id, staleCallbackUpdate(callback, oldStartedAt)),
      ).resolves.toBeNull();
      expect(await repository.getRevision(candidate.id)).toEqual(owner);
    },
  );

  it("does not reset an active winner with a stale preparation snapshot", async () => {
    const winner = await revision(
      "a0000000-0000-4000-8000-000000000031",
      AiProviderLifecycle.active,
      { completed: 1, total: 1 },
    );
    await createControl(winner.id, true);
    const before = await repository.getRevision(winner.id);
    await expect(
      repository.updateProgress(winner.id, {
        completed: 0,
        total: 0,
        failed: 0,
        elapsedMs: 0,
        startedAt: new Date("2026-08-11T02:00:00.000Z"),
        finishedAt: null,
        lifecycle: AiProviderLifecycle.preparing,
        expectedRevision: {
          updatedAt: winner.updatedAt,
          lifecycle: AiProviderLifecycle.validated,
          preparationStartedAt: winner.preparationStartedAt,
          preparationFinishedAt: winner.preparationFinishedAt,
        },
      }),
    ).resolves.toBeNull();
    expect(await repository.getRevision(winner.id)).toEqual(before);
    expect(await repository.getControl()).toMatchObject({
      enabled: true,
      activeConfigurationId: winner.id,
      activeConfiguration: {
        lifecycle: "active",
        preparationCompleted: 1,
        preparationTotal: 1,
      },
    });
  });

  it("keeps a superseded revision superseded when an active retest returns late", async () => {
    const a = await revision(
      "a0000000-0000-4000-8000-000000000032",
      AiProviderLifecycle.superseded,
      { completed: 1, total: 1 },
    );
    const b = await revision("a0000000-0000-4000-8000-000000000033", AiProviderLifecycle.active, {
      completed: 1,
      total: 1,
    });
    await createControl(b.id, true);
    const execution = await repository.createOrReuseProviderExecution(a.id, {
      testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION,
    });
    expect(await repository.startExecution(execution.id, 1)).toBe(true);
    await repository.setClaimedTestResult({
      id: a.id,
      executionId: execution.id,
      executionAttempt: 1,
      result: passingTestResult,
      status: "passed",
      embeddingDimensions: 3,
      testedAt: new Date("2026-08-11T02:00:00.000Z"),
      currentLifecycle: AiProviderLifecycle.active,
      compositeTestIdentity: a.compositeTestIdentity,
      outcome: "passed",
      failureCode: null,
      checks: [],
    });
    expect(await repository.getRevision(a.id)).toMatchObject({
      lifecycle: "superseded",
      testResult: passingTestResult,
    });
    expect(await repository.getControl()).toMatchObject({
      activeConfigurationId: b.id,
      activeConfiguration: { lifecycle: "active" },
    });
    expect(
      await prisma.aiProviderConfiguration.count({
        where: { lifecycle: AiProviderLifecycle.active },
      }),
    ).toBe(1);
  });

  it("discards a failed attempt while preserving active and rollback revisions", async () => {
    const active = await revision(
      "a0000000-0000-4000-8000-000000000006",
      AiProviderLifecycle.active,
    );
    const superseded = await revision(
      "a0000000-0000-4000-8000-000000000007",
      AiProviderLifecycle.superseded,
    );
    const failed = await revision(
      "a0000000-0000-4000-8000-000000000008",
      AiProviderLifecycle.failed,
    );
    await createControl(active.id, true);

    await expect(repository.discardDisposable(failed.id)).resolves.toBe(true);
    const control = await repository.getControl();
    expect(control?.enabled).toBe(true);
    expect(control?.activeConfigurationId).toBe(active.id);
    expect(control?.revisions.map(({ id }) => id)).toEqual(
      expect.arrayContaining([active.id, superseded.id]),
    );
    await expect(
      prisma.aiProviderConfiguration.findUnique({ where: { id: failed.id } }),
    ).resolves.toBeNull();
  });

  it("discards through the application service without changing active state", async () => {
    const active = await revision(
      "a0000000-0000-4000-8000-00000000000c",
      AiProviderLifecycle.active,
    );
    const superseded = await revision(
      "a0000000-0000-4000-8000-00000000000d",
      AiProviderLifecycle.superseded,
    );
    const failed = await revision(
      "a0000000-0000-4000-8000-00000000000e",
      AiProviderLifecycle.failed,
    );
    await createControl(active.id, true);
    const events: Record<string, unknown>[] = [];
    const service = new AiProviderConfigurationService(
      repository,
      discardCodec,
      discardEnvironment,
      undefined,
      undefined,
      {
        ...createNullLogger(),
        // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
        info: (_message, event) => events.push({ ...event }),
      },
    );

    await expect(service.discard(failed.id, "admin-1")).resolves.toEqual({
      discarded: true,
    });
    const control = await repository.getControl();
    expect(control?.activeConfigurationId).toBe(active.id);
    expect(control?.activeConfiguration).toMatchObject({
      id: active.id,
      lifecycle: "active",
    });
    expect(control?.revisions.map(({ id }) => id)).toEqual(
      expect.arrayContaining([active.id, superseded.id]),
    );
    expect(events).toContainEqual(
      expect.objectContaining({
        event: "ai_provider.discarded",
        actorId: "admin-1",
        revisionId: failed.id,
      }),
    );
  });

  it("does not delete missing or protected revisions", async () => {
    const active = await revision(
      "a0000000-0000-4000-8000-000000000009",
      AiProviderLifecycle.active,
    );
    const superseded = await revision(
      "a0000000-0000-4000-8000-00000000000a",
      AiProviderLifecycle.superseded,
    );
    await createControl(active.id, true);

    await expect(
      repository.discardDisposable("a0000000-0000-4000-8000-00000000000b"),
    ).resolves.toBe(false);
    await expect(repository.discardDisposable(superseded.id)).resolves.toBe(false);
    await expect(
      prisma.aiProviderConfiguration.findUnique({
        where: { id: superseded.id },
      }),
    ).resolves.toMatchObject({ lifecycle: AiProviderLifecycle.superseded });
  });

  it("represents unconfigured and disabled states without deleting revisions", async () => {
    await expect(repository.getControl()).resolves.toBeNull();

    const active = await revision(
      "a0000000-0000-4000-8000-000000000001",
      AiProviderLifecycle.active,
    );
    await createControl(active.id, false);

    await expect(repository.getControl()).resolves.toMatchObject({
      enabled: false,
      activeConfigurationId: active.id,
      activeConfiguration: { lifecycle: AiProviderLifecycle.active },
      revisions: [{ id: active.id }],
    });
  });

  it("round-trips active, preparing, failed, and superseded revisions", async () => {
    const active = await revision(
      "a0000000-0000-4000-8000-000000000002",
      AiProviderLifecycle.active,
    );
    const superseded = await revision(
      "a0000000-0000-4000-8000-000000000003",
      AiProviderLifecycle.superseded,
    );
    const preparing = await revision(
      "a0000000-0000-4000-8000-000000000004",
      AiProviderLifecycle.preparing,
      { completed: 4, total: 9 },
    );
    const failed = await revision(
      "a0000000-0000-4000-8000-000000000005",
      AiProviderLifecycle.failed,
      { completed: 4, total: 9, failed: 1 },
    );
    await createControl(active.id, true);

    const stored = await repository.getControl();

    expect(stored?.activeConfiguration?.id).toBe(active.id);
    expect(stored?.revisions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: active.id, lifecycle: "active" }),
        expect.objectContaining({
          id: superseded.id,
          lifecycle: "superseded",
        }),
        expect.objectContaining({
          id: preparing.id,
          lifecycle: "preparing",
          preparationCompleted: 4,
          preparationTotal: 9,
        }),
        expect.objectContaining({
          id: failed.id,
          lifecycle: "failed",
          preparationFailed: 1,
        }),
      ]),
    );
  });

  it("persists bounded provider test metadata", async () => {
    const candidate = await revision(
      "a0000000-0000-4000-8000-00000000000f",
      AiProviderLifecycle.draft,
    );
    const testedAt = new Date("2026-08-11T01:00:00.000Z");

    await repository.setTestResult({
      id: candidate.id,
      result: {
        status: "passed",
        generation: {
          status: "passed",
          capabilities: [{ capability: "structured_answer", status: "passed" }],
        },
        embeddings: { status: "passed", capabilities: [] },
        testedAt: testedAt.toISOString(),
      },
      status: "passed",
      embeddingDimensions: 3,
      testedAt,
      currentLifecycle: AiProviderLifecycle.draft,
    });

    await expect(
      prisma.aiProviderConfiguration.findUnique({
        where: { id: candidate.id },
        select: { testResult: true },
      }),
    ).resolves.toMatchObject({
      testResult: { generation: { status: "passed" } },
    });
  });

  it("reclaims a crashed processing attempt without allowing its late completion to overwrite the retry", async () => {
    const candidate = await revision(
      "a0000000-0000-4000-8000-000000000025",
      AiProviderLifecycle.draft,
    );
    const execution = await repository.createOrReuseProviderExecution(candidate.id, {
      testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION,
    });

    await expect(repository.startExecution(execution.id, 1)).resolves.toBe(true);
    await expect(repository.startExecution(execution.id, 1)).resolves.toBe(false);
    await expect(repository.startExecution(execution.id, 2)).resolves.toBe(true);
    await expect(
      repository.completeExecution(execution.id, "passed", {
        failureCode: null,
        checks: [],
        executionAttempt: 1,
      }),
    ).resolves.toBe(false);
    await expect(
      repository.completeExecution(execution.id, "passed", {
        failureCode: null,
        checks: [],
        executionAttempt: 2,
      }),
    ).resolves.toBe(true);

    await expect(
      prisma.aiProviderTestExecution.findUnique({
        where: { id: execution.id },
        select: { state: true, outcome: true, executionAttempt: true },
      }),
    ).resolves.toEqual({
      state: "completed",
      outcome: "passed",
      executionAttempt: 2,
    });
  });
});
