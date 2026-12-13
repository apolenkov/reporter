import { AiProviderLifecycle, AiProviderProfile } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaService } from "../../../infrastructure/prisma/prisma.service.js";
import {
  cleanDatabase,
  createTestPrisma,
  disconnectTestPrisma,
} from "../../../test-utils/prisma-test-helper.js";
import { AiProviderConfigurationRepository } from "./ai-provider.repository.js";
import { AI_PROVIDER_TEST_SUITE_VERSION } from "./ai-provider-test.queue.js";

const prisma = createTestPrisma();
const repository = new AiProviderConfigurationRepository(
  prisma as unknown as PrismaService,
);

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

const createControl = (
  activeConfigurationId: string | null,
  enabled: boolean,
) =>
  prisma.aiProviderControl.create({
    data: { id: "singleton", activeConfigurationId, enabled },
  });

describe("AI provider control-plane database states", () => {
  beforeEach(async () => {
    await cleanDatabase();
    await prisma.semanticSourceState.create({ data: { id: "singleton" } });
  });

  afterAll(async () => {
    await disconnectTestPrisma();
  });

  it.each(["inconclusive", "incompatible"] as const)(
    "creates one new execution when a %s provider test is retried",
    async (terminalOutcome) => {
      const candidate = await revision(
        "a0000000-0000-4000-8000-00000000001f",
        AiProviderLifecycle.failed,
      );
      const request = {
        testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION,
      };
      const first = await repository.createOrReuseProviderExecution(
        candidate.id,
        request,
      );
      await repository.startExecution(first.id);
      const checkOutcome =
        terminalOutcome === "incompatible" ? "incompatible" : "inconclusive";
      await repository.completeExecution(first.id, terminalOutcome, {
        failureCode:
          terminalOutcome === "inconclusive"
            ? "provider_transient_failure"
            : null,
        checks: [
          {
            code: "generation.authentication",
            outcome: checkOutcome,
            passedCount: 0,
            failedCount: 1,
          },
          {
            code: "embeddings.authentication",
            outcome: "passed",
            passedCount: 1,
            failedCount: 0,
          },
        ],
      });

      await expect(
        prisma.aiProviderTestExecution.findUnique({
          where: { id: first.id },
          select: { identity: true, testSuiteVersion: true, checks: true },
        }),
      ).resolves.toEqual({
        identity: `${candidate.compositeTestIdentity}:revision:${candidate.id}`,
        testSuiteVersion: request.testSuiteVersion,
        checks: [
          {
            code: "generation.authentication",
            outcome: checkOutcome,
            passedCount: 0,
            failedCount: 1,
          },
          {
            code: "embeddings.authentication",
            outcome: "passed",
            passedCount: 1,
            failedCount: 0,
          },
        ],
      });

      const retried = await Promise.all([
        repository.createOrReuseProviderExecution(candidate.id, request),
        repository.createOrReuseProviderExecution(candidate.id, request),
      ]);

      expect(new Set(retried.map(({ id }) => id)).size).toBe(1);
      expect(retried[0].id).not.toBe(first.id);
      await expect(
        prisma.aiProviderTestExecution.count({
          where: { providerRevisionId: candidate.id },
        }),
      ).resolves.toBe(2);
    },
  );

  it("creates a fresh execution for an explicit retest after a passed run", async () => {
    const candidate = await revision(
      "a0000000-0000-4000-8000-00000000001e",
      AiProviderLifecycle.failed,
    );
    const request = { testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION };
    const first = await repository.createOrReuseProviderExecution(
      candidate.id,
      request,
    );
    await repository.startExecution(first.id);
    await repository.completeExecution(first.id, "passed", {
      failureCode: null,
      checks: [],
    });

    const retest = await repository.createOrReuseProviderExecution(
      candidate.id,
      request,
    );
    expect(retest).toMatchObject({ created: true, state: "queued" });
    expect(retest.id).not.toBe(first.id);
    await expect(
      prisma.aiProviderTestExecution.count({
        where: { providerRevisionId: candidate.id },
      }),
    ).resolves.toBe(2);
  });

  it("does not activate from a passed execution belonging to an older suite", async () => {
    const candidate = await revision(
      "a0000000-0000-4000-8000-00000000001d",
      AiProviderLifecycle.preparing,
      { completed: 120, total: 120 },
    );
    await createControl(null, false);
    const oldExecution = await repository.createOrReuseProviderExecution(
      candidate.id,
      { testSuiteVersion: "provider-test-v1" },
    );
    await repository.startExecution(oldExecution.id);
    await repository.completeExecution(oldExecution.id, "passed", {
      failureCode: null,
      checks: [],
    });

    await expect(
      repository.activateRevision(
        candidate.id,
        new Date("2026-08-11T02:00:00.000Z"),
        {
          mode: "prepared",
          sourceFingerprint: "prepared",
          sourceGeneration: 0n,
        },
      ),
    ).resolves.toBe(false);
    await expect(repository.getControl()).resolves.toMatchObject({
      activeConfigurationId: null,
      enabled: false,
    });
  });

  it("does not reuse a terminal execution from another revision", async () => {
    const previous = await revision(
      "a0000000-0000-4000-8000-000000000020",
      AiProviderLifecycle.failed,
    );
    const candidate = await revision(
      "a0000000-0000-4000-8000-000000000021",
      AiProviderLifecycle.draft,
    );
    await prisma.aiProviderConfiguration.update({
      where: { id: candidate.id },
      data: { compositeTestIdentity: previous.compositeTestIdentity },
    });
    const request = { testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION };
    const previousExecution = await repository.createOrReuseProviderExecution(
      previous.id,
      request,
    );
    await repository.completeExecution(
      previousExecution.id,
      "configuration_error",
      {
        failureCode: "provider_authentication_failed",
        checks: [],
      },
    );

    const current = await repository.createOrReuseProviderExecution(
      candidate.id,
      request,
    );

    expect(current).toMatchObject({ created: true });
    expect(current.id).not.toBe(previousExecution.id);
    await expect(
      prisma.aiProviderTestExecution.findUnique({
        where: { id: current.id },
        select: { identity: true, providerRevisionId: true, state: true },
      }),
    ).resolves.toEqual({
      identity: `${previous.compositeTestIdentity}:revision:${candidate.id}`,
      providerRevisionId: candidate.id,
      state: "queued",
    });
  });

  it("activates from a passed revision-scoped provider execution", async () => {
    const candidate = await revision(
      "a0000000-0000-4000-8000-000000000022",
      AiProviderLifecycle.preparing,
      { completed: 120, total: 120 },
    );
    await createControl(null, false);
    const execution = await repository.createOrReuseProviderExecution(
      candidate.id,
      { testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION },
    );
    await repository.startExecution(execution.id);
    await repository.completeExecution(execution.id, "passed", {
      failureCode: null,
      checks: [],
    });

    await expect(
      repository.activateRevision(
        candidate.id,
        new Date("2026-08-11T02:00:00.000Z"),
        {
          mode: "prepared",
          sourceFingerprint: "prepared",
          sourceGeneration: 0n,
        },
      ),
    ).resolves.toBe(true);
    await expect(repository.getControl()).resolves.toMatchObject({
      enabled: true,
      activeConfigurationId: candidate.id,
      activeConfiguration: {
        id: candidate.id,
        lifecycle: "active",
      },
    });
  });

  it("rejects activation when a report source changes after preparation", async () => {
    const candidate = await revision(
      "a0000000-0000-4000-8000-000000000023",
      AiProviderLifecycle.preparing,
      { completed: 1, total: 1 },
    );
    await createControl(null, false);
    const preparedGeneration = (
      await prisma.semanticSourceState.upsert({
        where: { id: "singleton" },
        create: { id: "singleton" },
        update: {},
        select: { generation: true },
      })
    ).generation;
    await repository.updateProgress(candidate.id, {
      completed: 1,
      total: 1,
      failed: 0,
      elapsedMs: 1,
      startedAt: new Date("2026-08-11T01:00:00.000Z"),
      finishedAt: new Date("2026-08-11T01:00:01.000Z"),
      sourceFingerprint: "prepared",
      sourceGeneration: preparedGeneration,
      expectedRevision: {
        updatedAt: candidate.updatedAt,
        lifecycle: candidate.lifecycle,
        preparationStartedAt: candidate.preparationStartedAt,
        preparationFinishedAt: candidate.preparationFinishedAt,
      },
    });
    const execution = await repository.createOrReuseProviderExecution(
      candidate.id,
      { testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION },
    );
    await repository.startExecution(execution.id);
    await repository.completeExecution(execution.id, "passed", {
      failureCode: null,
      checks: [],
    });

    await prisma.report.create({
      data: {
        id: "a0000000-0000-4000-8000-000000000123",
        periodStart: new Date("2026-04-14"),
        periodEnd: new Date("2026-04-20"),
        deadline: new Date("2026-04-18"),
      },
    });

    await expect(
      repository.activateRevision(
        candidate.id,
        new Date("2026-08-11T02:00:00.000Z"),
        {
          mode: "prepared",
          sourceFingerprint: "prepared",
          sourceGeneration: preparedGeneration,
        },
      ),
    ).resolves.toBe(false);
    await expect(repository.getControl()).resolves.toMatchObject({
      activeConfigurationId: null,
      enabled: false,
    });
  });

  it("copies active readiness when the embedding scope is unchanged", async () => {
    const active = await revision(
      "a0000000-0000-4000-8000-000000000026",
      AiProviderLifecycle.active,
      { completed: 120, total: 120 },
    );
    const candidate = await revision(
      "a0000000-0000-4000-8000-000000000027",
      AiProviderLifecycle.validated,
    );
    await prisma.aiProviderConfiguration.update({
      where: { id: candidate.id },
      data: {
        preparationCompleted: 0,
        preparationTotal: 0,
        preparationFailed: 0,
        preparationStartedAt: null,
        preparationFinishedAt: null,
        preparationElapsedMs: 0,
        preparationSourceFingerprint: null,
        preparationSourceGeneration: null,
      },
    });
    await createControl(active.id, true);
    const execution = await repository.createOrReuseProviderExecution(
      candidate.id,
      { testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION },
    );
    await repository.startExecution(execution.id);
    await repository.completeExecution(execution.id, "passed", {
      failureCode: null,
      checks: [],
    });
    const readiness = {
      mode: "reuse_active_scope" as const,
      activeRevisionId: active.id,
      sourceFingerprint: "prepared",
      sourceGeneration: 0n,
    };

    await expect(
      repository.activateRevision(
        candidate.id,
        new Date("2026-08-11T01:30:00.000Z"),
        { ...readiness, activeRevisionId: candidate.id },
      ),
    ).resolves.toBe(false);
    await expect(
      repository.activateRevision(
        candidate.id,
        new Date("2026-08-11T01:31:00.000Z"),
        readiness,
      ),
    ).resolves.toBe(false);

    await prisma.aiProviderConfiguration.update({
      where: { id: candidate.id },
      data: { embeddingScopeIdentity: active.embeddingScopeIdentity },
    });
    await prisma.aiProviderConfiguration.update({
      where: { id: active.id },
      data: { preparationFinishedAt: null },
    });
    await expect(
      repository.activateRevision(
        candidate.id,
        new Date("2026-08-11T01:32:00.000Z"),
        readiness,
      ),
    ).resolves.toBe(false);
    await prisma.aiProviderConfiguration.update({
      where: { id: active.id },
      data: { preparationFinishedAt: active.preparationFinishedAt },
    });
    await expect(repository.getControl()).resolves.toMatchObject({
      enabled: true,
      activeConfigurationId: active.id,
      activeConfiguration: { id: active.id, lifecycle: "active" },
    });

    await expect(
      repository.activateRevision(
        candidate.id,
        new Date("2026-08-11T02:00:00.000Z"),
        readiness,
      ),
    ).resolves.toBe(true);

    await expect(
      prisma.aiProviderConfiguration.findUnique({
        where: { id: candidate.id },
        select: {
          lifecycle: true,
          preparationCompleted: true,
          preparationTotal: true,
          preparationFailed: true,
          preparationStartedAt: true,
          preparationFinishedAt: true,
          preparationElapsedMs: true,
          preparationSourceFingerprint: true,
          preparationSourceGeneration: true,
        },
      }),
    ).resolves.toEqual({
      lifecycle: AiProviderLifecycle.active,
      preparationCompleted: active.preparationCompleted,
      preparationTotal: active.preparationTotal,
      preparationFailed: active.preparationFailed,
      preparationStartedAt: active.preparationStartedAt,
      preparationFinishedAt: active.preparationFinishedAt,
      preparationElapsedMs: active.preparationElapsedMs,
      preparationSourceFingerprint: active.preparationSourceFingerprint,
      preparationSourceGeneration: active.preparationSourceGeneration,
    });
    await expect(repository.getControl()).resolves.toMatchObject({
      enabled: true,
      activeConfigurationId: candidate.id,
      activeConfiguration: { id: candidate.id, lifecycle: "active" },
    });
  });
});
