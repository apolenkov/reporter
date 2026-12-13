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

  it("activates an unchanged scope after report sources advance", async () => {
    const active = await revision(
      "a0000000-0000-4000-8000-000000000028",
      AiProviderLifecycle.active,
      { completed: 120, total: 120 },
    );
    const candidate = await revision(
      "a0000000-0000-4000-8000-000000000029",
      AiProviderLifecycle.validated,
    );
    await prisma.aiProviderConfiguration.update({
      where: { id: candidate.id },
      data: { embeddingScopeIdentity: active.embeddingScopeIdentity },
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
    await prisma.semanticSourceState.update({
      where: { id: "singleton" },
      data: { generation: { increment: 1 } },
    });

    await expect(
      repository.activateRevision(
        candidate.id,
        new Date("2026-08-11T02:00:00.000Z"),
        {
          mode: "reuse_active_scope",
          activeRevisionId: active.id,
          sourceFingerprint: "prepared",
          sourceGeneration: 0n,
        },
      ),
    ).resolves.toBe(true);
    await expect(repository.getControl()).resolves.toMatchObject({
      enabled: true,
      activeConfigurationId: candidate.id,
      activeConfiguration: { id: candidate.id, lifecycle: "active" },
    });
    await expect(
      prisma.aiProviderConfiguration.findUnique({
        where: { id: candidate.id },
        select: {
          lifecycle: true,
          preparationSourceFingerprint: true,
          preparationSourceGeneration: true,
        },
      }),
    ).resolves.toEqual({
      lifecycle: AiProviderLifecycle.active,
      preparationSourceFingerprint: "prepared",
      preparationSourceGeneration: 0n,
    });
  });

  it("keeps revision evidence and execution identity on the latest provider-test claim", async () => {
    const candidate = await revision(
      "a0000000-0000-4000-8000-000000000026",
      AiProviderLifecycle.draft,
    );
    const execution = await repository.createOrReuseProviderExecution(
      candidate.id,
      { testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION },
    );
    const latest = {
      result: passingTestResult,
      status: "passed" as const,
      embeddingDimensions: 3,
      testedAt: new Date("2026-08-11T00:00:02.000Z"),
      currentLifecycle: AiProviderLifecycle.draft,
      generationCompatibilityIdentity: "generation-attempt-2",
      embeddingScopeIdentity: "embedding-attempt-2",
      compositeTestIdentity: "composite-attempt-2",
    };
    await expect(repository.startExecution(execution.id, 1)).resolves.toBe(
      true,
    );
    await expect(repository.startExecution(execution.id, 2)).resolves.toBe(
      true,
    );
    await expect(
      repository.setClaimedTestResult({
        ...latest,
        executionId: execution.id,
        executionAttempt: 2,
        id: candidate.id,
        outcome: "passed",
        failureCode: null,
        checks: [],
      }),
    ).resolves.toEqual(expect.objectContaining({ id: candidate.id }));
    await expect(
      repository.setClaimedTestResult({
        ...latest,
        executionId: execution.id,
        executionAttempt: 1,
        id: candidate.id,
        result: { ...passingTestResult, status: "failed" },
        status: "failed",
        embeddingDimensions: null,
        testedAt: new Date("2026-08-11T00:00:03.000Z"),
        outcome: "incompatible",
        failureCode: null,
        checks: [],
        compositeTestIdentity: "composite-attempt-1",
      }),
    ).resolves.toBeNull();
    await expect(repository.startExecution(execution.id, 3)).resolves.toBe(
      false,
    );
    await expect(
      prisma.aiProviderConfiguration.findUnique({
        where: { id: candidate.id },
        select: { testResult: true, compositeTestIdentity: true },
      }),
    ).resolves.toEqual({
      testResult: passingTestResult,
      compositeTestIdentity: "composite-attempt-2",
    });
    const storedExecution = await prisma.aiProviderTestExecution.findUnique({
      where: { id: execution.id },
      select: { identity: true, state: true, executionAttempt: true },
    });
    expect(storedExecution).toMatchObject({
      state: "completed",
      executionAttempt: 2,
    });
    expect(storedExecution?.identity).toContain("composite-attempt-2");
  });

  it("allows only one concurrent provider activation to win the pointer race", async () => {
    const current = await revision(
      "a0000000-0000-4000-8000-000000000010",
      AiProviderLifecycle.active,
    );
    const candidateA = await revision(
      "a0000000-0000-4000-8000-000000000011",
      AiProviderLifecycle.validated,
    );
    const candidateB = await revision(
      "a0000000-0000-4000-8000-000000000012",
      AiProviderLifecycle.validated,
    );
    await createControl(current.id, true);
    await Promise.all(
      [candidateA, candidateB].map((candidate) =>
        prisma.aiProviderTestExecution.create({
          data: {
            identity: candidate.compositeTestIdentity,
            providerRevisionId: candidate.id,
            testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION,
            state: "completed",
            outcome: "passed",
            checks: [],
            requestedAt: new Date("2026-08-11T01:00:00.000Z"),
            startedAt: new Date("2026-08-11T01:00:01.000Z"),
            completedAt: new Date("2026-08-11T01:00:02.000Z"),
          },
        }),
      ),
    );

    const results = await Promise.all([
      repository.activateRevision(
        candidateA.id,
        new Date("2026-08-11T02:00:00.000Z"),
        {
          mode: "prepared",
          sourceFingerprint: "prepared",
          sourceGeneration: 0n,
        },
      ),
      repository.activateRevision(
        candidateB.id,
        new Date("2026-08-11T02:00:01.000Z"),
        {
          mode: "prepared",
          sourceFingerprint: "prepared",
          sourceGeneration: 0n,
        },
      ),
    ]);

    expect(results.filter(Boolean)).toHaveLength(1);
    const control = await prisma.aiProviderControl.findUnique({
      where: { id: "singleton" },
    });
    expect([candidateA.id, candidateB.id]).toContain(
      control?.activeConfigurationId,
    );
    await expect(
      prisma.aiProviderConfiguration.count({
        where: {
          id: { in: [candidateA.id, candidateB.id] },
          lifecycle: AiProviderLifecycle.active,
        },
      }),
    ).resolves.toBe(1);
  });

  // C0976: an activation that commits between the control read and the
  // revision read must not yield a control whose active pointer and revision
  // list describe different states.
  it("reads the control and its revisions from one snapshot across an activation", async () => {
    const current = await revision(
      "a0000000-0000-4000-8000-000000000020",
      AiProviderLifecycle.active,
    );
    const candidate = await revision(
      "a0000000-0000-4000-8000-000000000021",
      AiProviderLifecycle.validated,
    );
    await createControl(current.id, true);
    await prisma.aiProviderTestExecution.create({
      data: {
        identity: candidate.compositeTestIdentity,
        providerRevisionId: candidate.id,
        testSuiteVersion: AI_PROVIDER_TEST_SUITE_VERSION,
        state: "completed",
        outcome: "passed",
        checks: [],
        requestedAt: new Date("2026-08-11T01:00:00.000Z"),
        startedAt: new Date("2026-08-11T01:00:01.000Z"),
        completedAt: new Date("2026-08-11T01:00:02.000Z"),
      },
    });
    let reachRevisionRead!: () => void;
    const revisionReadReached = new Promise<void>((resolve) => {
      reachRevisionRead = resolve;
    });
    let releaseRevisionRead!: () => void;
    const revisionReadReleased = new Promise<void>((resolve) => {
      releaseRevisionRead = resolve;
    });
    let finishControlRead!: () => void;
    const controlReadFinished = new Promise<void>((resolve) => {
      finishControlRead = resolve;
    });
    // Test-side barrier: the control row is read first, then the revision
    // list waits until the activation below has committed.
    const pausedPrisma = prisma.$extends({
      query: {
        aiProviderControl: {
          async findUnique({ args, query }) {
            const row = await query(args);
            finishControlRead();
            return row;
          },
        },
        aiProviderConfiguration: {
          async findMany({ args, query }) {
            reachRevisionRead();
            await revisionReadReleased;
            return query(args);
          },
        },
      },
    });
    const pausedRepository = new AiProviderConfigurationRepository(
      pausedPrisma as unknown as PrismaService,
    );

    const read = pausedRepository.getControl();
    await Promise.all([revisionReadReached, controlReadFinished]);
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
    ).resolves.toBeTruthy();
    releaseRevisionRead();
    const control = await read;

    const activeInList = (control?.revisions ?? [])
      .filter((entry) => entry.lifecycle === AiProviderLifecycle.active)
      .map((entry) => entry.id);
    expect(activeInList).toEqual([control?.activeConfiguration?.id]);
    expect(control?.activeConfigurationId).toBe(
      control?.activeConfiguration?.id,
    );
  });
});
