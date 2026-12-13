import type { AiProviderConfigurationRead } from "@weeklyreport/shared";
import { type Job, UnrecoverableError } from "bullmq";
import { describe, expect, it, vi } from "vitest";

import { type AppLogger, createNullLogger } from "../../../lib/logger.js";
import { AiProviderConfigurationService } from "../application/ai-provider.service.js";
import {
  type Completion,
  createJob,
  executedTest,
  type ExecutionOutcome,
  type ExecutionState,
  jobData,
  type PersistedCheck,
  type ProcessorTestSeam,
  STUB_ENV,
} from "./ai-provider-test.processor.fixtures.js";
import { AiProviderTestProcessor } from "./ai-provider-test.processor.js";
import type { AiProviderTestJobData } from "./ai-provider-test.queue.js";

const createExecutionHarness = (
  initialState: "queued" | "completed" = "queued",
) => {
  let state: ExecutionState = initialState;
  const stateHistory: ExecutionState[] = [state];
  let executionAttempt: number | null = null;
  let completion: Completion | null = null;

  const repository = {
    startExecution: vi.fn((executionId: string, attempt: number) => {
      if (executionId !== jobData.executionId || state === "completed") {
        return Promise.resolve(false);
      }
      if (state === "running" && executionAttempt === attempt) {
        return Promise.resolve(false);
      }
      if (
        state === "running" &&
        (executionAttempt === null || executionAttempt > attempt)
      ) {
        return Promise.resolve(false);
      }
      state = "running";
      executionAttempt = attempt;
      stateHistory.push(state);
      return Promise.resolve(true);
    }),
    getExecution: vi.fn((executionId: string) =>
      Promise.resolve(
        executionId === jobData.executionId && state === "running"
          ? { providerRevisionId: "provider-revision-1" }
          : null,
      ),
    ),
    completeExecution: vi.fn(
      (
        executionId: string,
        outcome: ExecutionOutcome,
        {
          failureCode,
          checks = [],
          executionAttempt: attempt,
        }: Readonly<{
          failureCode: string | null;
          checks?: readonly PersistedCheck[];
          executionAttempt: number;
        }>,
      ) => {
        if (
          executionId !== jobData.executionId ||
          state !== "running" ||
          executionAttempt !== attempt
        ) {
          return Promise.resolve(false);
        }
        completion = { outcome, failureCode, checks };
        state = "completed";
        stateHistory.push(state);
        return Promise.resolve(true);
      },
    ),
  };

  return {
    repository,
    stateHistory,
    completion: () => completion,
  };
};

const createProcessor = (
  repository: ReturnType<typeof createExecutionHarness>["repository"],
  executeTest: ReturnType<typeof vi.fn>,
  logger: AppLogger = createNullLogger(),
): AiProviderTestProcessor =>
  new AiProviderTestProcessor(
    repository as never,
    { executeTest } as unknown as AiProviderConfigurationService,
    STUB_ENV,
    logger,
    null,
  );

describe("AiProviderTestProcessor.processJob", () => {
  it("starts a queued execution and delegates atomic success persistence", async () => {
    const harness = createExecutionHarness();
    const executeTest = vi.fn().mockResolvedValue(executedTest());
    const processor = createProcessor(harness.repository, executeTest);

    await (processor as unknown as ProcessorTestSeam).processJob(createJob());

    expect(harness.stateHistory).toStrictEqual(["queued", "running"]);
    expect(executeTest).toHaveBeenCalledWith("provider-revision-1", "worker", {
      id: "execution-1",
      attempt: 1,
    });
    expect(harness.repository.completeExecution).not.toHaveBeenCalled();
  });

  it("rejects malformed job data as unrecoverable before touching the repository", async () => {
    const harness = createExecutionHarness();
    const processor = createProcessor(harness.repository, vi.fn());

    await expect(
      (processor as unknown as ProcessorTestSeam).processJob({
        ...createJob(),
        data: {},
      } as Job<AiProviderTestJobData>),
    ).rejects.toBeInstanceOf(UnrecoverableError);
    expect(harness.repository.startExecution).not.toHaveBeenCalled();
  });

  it("does not call the capability provider when another worker already owns the execution", async () => {
    const harness = createExecutionHarness("completed");
    const executeTest = vi.fn();
    const processor = createProcessor(harness.repository, executeTest);

    await (processor as unknown as ProcessorTestSeam).processJob(createJob());

    expect(harness.repository.startExecution).toHaveBeenCalledWith(
      "execution-1",
      1,
    );
    expect(harness.repository.getExecution).not.toHaveBeenCalled();
    expect(executeTest).not.toHaveBeenCalled();
    expect(harness.repository.completeExecution).not.toHaveBeenCalled();
    expect(harness.stateHistory).toStrictEqual(["completed"]);
  });

  it("classifies an authentication failure and persists it as a terminal configuration error", async () => {
    const harness = createExecutionHarness();
    const executeTest = vi.fn().mockRejectedValue({
      statusCode: 401,
      retryable: false,
    });
    const processor = createProcessor(harness.repository, executeTest);

    await (processor as unknown as ProcessorTestSeam).processJob(createJob());

    expect(harness.stateHistory).toStrictEqual([
      "queued",
      "running",
      "completed",
    ]);
    expect(harness.completion()).toStrictEqual({
      outcome: "configuration_error",
      failureCode: "provider_authentication_failed",
      checks: [],
    });
  });

  it.each([
    {
      label: "retryable provider failure",
      error: {
        statusCode: 503,
        retryable: true,
        message: "upstream unavailable sk-retry-secret",
      },
      outcome: "inconclusive",
      failureCode: "provider_transient_failure",
    },
    {
      label: "schema contract failure",
      error: new Error(
        "provider response failed schema validation sk-schema-secret",
      ),
      outcome: "incompatible",
      failureCode: "provider_contract_incompatible",
    },
    {
      label: "generic provider failure",
      error: new Error("socket hang up sk-generic-secret"),
      outcome: "inconclusive",
      failureCode: "provider_unavailable",
    },
  ])(
    "persists a $label as a bounded $failureCode outcome without raw error details",
    async ({ error, outcome, failureCode }) => {
      const harness = createExecutionHarness();
      const executeTest = vi.fn().mockRejectedValue(error);
      const processor = createProcessor(harness.repository, executeTest);

      await (processor as unknown as ProcessorTestSeam).processJob(createJob());

      expect(harness.stateHistory).toStrictEqual([
        "queued",
        "running",
        "completed",
      ]);
      expect(harness.completion()).toStrictEqual({
        outcome,
        failureCode,
        checks: [],
      });
      expect(
        JSON.stringify(harness.repository.completeExecution.mock.calls),
      ).not.toContain("sk-");
    },
  );

  it("reclaims a stalled retry and prevents the late old worker from completing its newer claim", async () => {
    const harness = createExecutionHarness();
    const firstProviderResponse =
      Promise.withResolvers<AiProviderConfigurationRead>();
    const executeTest = vi
      .fn()
      .mockReturnValueOnce(firstProviderResponse.promise)
      .mockResolvedValueOnce(executedTest());
    const processor = createProcessor(harness.repository, executeTest);

    const firstAttempt = (processor as unknown as ProcessorTestSeam).processJob(
      createJob(),
    );
    await vi.waitFor(() => expect(executeTest).toHaveBeenCalledTimes(1));

    await (processor as unknown as ProcessorTestSeam).processJob({
      data: jobData,
      attemptsStarted: 2,
    } as Job<AiProviderTestJobData>);

    firstProviderResponse.resolve(executedTest());
    await firstAttempt;

    expect(harness.stateHistory).toStrictEqual([
      "queued",
      "running",
      "running",
    ]);
    expect(harness.repository.startExecution).toHaveBeenNthCalledWith(
      2,
      "execution-1",
      2,
    );
    expect(harness.repository.completeExecution).not.toHaveBeenCalled();
  });
});
