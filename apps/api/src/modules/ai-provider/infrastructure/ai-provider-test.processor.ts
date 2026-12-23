import { Inject, Injectable } from "@nestjs/common";
import type { AiProviderTestOutcome } from "@weeklyreport/shared";
import { type Job, UnrecoverableError } from "bullmq";
import { ClsService } from "nestjs-cls";

import { RawBullMqProcessor } from "../../../infrastructure/bullmq/pdf-export/raw-bullmq-processor.js";
import { WorkerLivenessRegistry } from "../../../infrastructure/bullmq/terminal-job-removal/worker-liveness.registry.js";
import { jobDataStringField } from "../../../infrastructure/bullmq/terminal-job-removal/worker-observability.js";
import { ENV_CONFIG } from "../../../infrastructure/config/config.module.js";
import type { EnvConfig } from "../../../infrastructure/config/env.schema.js";
import { APP_LOGGER } from "../../../lib/audit-logger.js";
import type { AppLogger } from "../../../lib/logger/logger.js";
import { AiProviderConfigurationService } from "../application/ai-provider/ai-provider.service.js";
import type { ProviderExecutionCompletion } from "./ai-provider/ai-provider.repository.executions.js";
import { AiProviderConfigurationRepository } from "./ai-provider/ai-provider.repository.js";
import {
  AI_PROVIDER_TEST_QUEUE_NAME,
  type AiProviderTestJobData,
  aiProviderTestJobDataSchema,
} from "./ai-provider-test.queue.js";

interface ExecutionClaim {
  readonly executionId: string;
  readonly executionAttempt: number;
}

interface ClaimedExecutionCompletion {
  readonly failureCode: string | null;
  readonly checks: ProviderExecutionCompletion["checks"];
  readonly executionAttempt: number;
}

interface ProviderFailure {
  readonly statusCode: number | undefined;
  readonly retryable: boolean;
}

interface FailureClassification {
  readonly outcome: Exclude<AiProviderTestOutcome, "passed">;
  readonly failureCode: string;
}

@Injectable()
export class AiProviderTestProcessor extends RawBullMqProcessor<AiProviderTestJobData> {
  protected readonly queueName = AI_PROVIDER_TEST_QUEUE_NAME;
  protected readonly spanName = "ai-provider-test.execute";

  constructor(
    @Inject(AiProviderConfigurationRepository)
    private readonly repository: AiProviderConfigurationRepository,
    @Inject(AiProviderConfigurationService)
    private readonly providerService: AiProviderConfigurationService,
    @Inject(ENV_CONFIG)
    env: EnvConfig,
    @Inject(APP_LOGGER)
    logger: AppLogger,
    @Inject(ClsService)
    cls: ClsService | null,
    @Inject(WorkerLivenessRegistry)
    workerLiveness?: WorkerLivenessRegistry,
  ) {
    super(env, logger, cls, workerLiveness);
  }

  protected override readonly extraWorkerOptions = (): { concurrency: number } => ({
    concurrency: 1,
  });

  protected readonly onJobFailed = async (
    job: Job<AiProviderTestJobData> | undefined,
  ): Promise<void> => {
    // job.data is untrusted Redis JSON: a null/primitive payload or a
    // non-string id must neither crash the hook nor reach durable writes.
    const executionId = jobDataStringField(job?.data, "executionId");
    this.logger.error("AI provider test job failed", {
      executionId,
      failureCode: AI_PROVIDER_TEST_JOB_FAILED,
    });
    if (!job) return;
    const claim = exhaustedExecutionClaim(job, executionId);
    if (claim) await this.recordExhaustedExecution(claim);
  };

  private readonly recordExhaustedExecution = async ({
    executionId,
    executionAttempt,
  }: ExecutionClaim): Promise<void> => {
    try {
      await this.completeClaimedExecution(executionId, "inconclusive", {
        failureCode: AI_PROVIDER_TEST_JOB_FAILED,
        checks: [],
        executionAttempt,
      });
    } catch {
      // A rejected terminal write leaves the row running for the manual queue
      // retry; log fixed identity fields only — error payloads can carry
      // provider credentials.
      this.logger.error("AI provider test execution terminal write failed", {
        executionId,
        executionAttempt,
        failureCode: AI_PROVIDER_TEST_JOB_FAILED,
      });
    }
  };

  protected readonly processJob = async (job: Job<AiProviderTestJobData>): Promise<void> => {
    const parsed = aiProviderTestJobDataSchema.safeParse(job.data);
    if (!parsed.success) {
      throw new UnrecoverableError("AI provider test job data is invalid");
    }
    const { executionId } = parsed.data;
    const executionAttempt = job.attemptsStarted;
    if (!isProcessingAttempt(executionAttempt)) {
      throw new Error("AI provider test job has no processing attempt");
    }
    if (!(await this.repository.startExecution(executionId, executionAttempt))) {
      return;
    }
    const execution = await this.repository.getExecution(executionId);
    if (!execution) return;
    try {
      await this.providerService.executeTest(execution.providerRevisionId, "worker", {
        id: executionId,
        attempt: executionAttempt,
      });
    } catch (error) {
      const classification = classifyFailure(error);
      await this.completeClaimedExecution(executionId, classification.outcome, {
        failureCode: classification.failureCode,
        checks: [],
        executionAttempt,
      });
    }
  };

  private readonly completeClaimedExecution = async (
    executionId: string,
    outcome: AiProviderTestOutcome,
    completion: ClaimedExecutionCompletion,
  ): Promise<void> => {
    const completed = await this.repository.completeExecution(executionId, outcome, completion);
    if (completed) return;
    this.logger.warn("AI provider test execution claim was superseded", {
      executionId,
      executionAttempt: completion.executionAttempt,
    });
  };
}

const isProcessingAttempt = (attempt: number): boolean =>
  Number.isSafeInteger(attempt) && attempt >= 1;

// A counter BullMQ never produced cannot prove exhaustion.
const mayStillRetry = (job: Job<AiProviderTestJobData>): boolean =>
  !Number.isSafeInteger(job.attemptsMade) || job.attemptsMade < (job.opts.attempts ?? 1);

/** The execution a terminally failed job may close, or null when it must not write. */
const exhaustedExecutionClaim = (
  job: Job<AiProviderTestJobData>,
  executionId: string | undefined,
): ExecutionClaim | null => {
  // The enqueuer sets the BullMQ job id to the execution id, so a mismatched
  // or empty identity marks a stale/foreign delivery that must not write.
  if (!executionId || job.id !== executionId) return null;
  // The durable claim identity is attemptsStarted; attemptsMade only decides
  // whether the retry budget is exhausted and this failure is terminal.
  const executionAttempt = job.attemptsStarted;
  if (!isProcessingAttempt(executionAttempt) || mayStillRetry(job)) return null;
  return { executionId, executionAttempt };
};

const classifyProviderFailure = (error: ProviderFailure): FailureClassification | null => {
  if (error.statusCode === HTTP_UNAUTHORIZED || error.statusCode === HTTP_FORBIDDEN) {
    return {
      outcome: "configuration_error",
      failureCode: "provider_authentication_failed",
    };
  }
  if (error.retryable) {
    return {
      outcome: "inconclusive",
      failureCode: "provider_transient_failure",
    };
  }
  return null;
};

const classifyFailure = (error: unknown): FailureClassification => {
  const providerFailure = isProviderFailure(error) ? classifyProviderFailure(error) : null;
  if (providerFailure) return providerFailure;
  if (error instanceof Error && /protocol|schema|shape|invalid/iu.test(error.message)) {
    return {
      outcome: "incompatible",
      failureCode: "provider_contract_incompatible",
    };
  }
  return { outcome: "inconclusive", failureCode: "provider_unavailable" };
};

const isProviderFailure = (error: unknown): error is ProviderFailure =>
  typeof error === "object" && error !== null && "statusCode" in error && "retryable" in error;

const HTTP_UNAUTHORIZED = 401;
const HTTP_FORBIDDEN = 403;
const AI_PROVIDER_TEST_JOB_FAILED = "ai_provider_test_job_failed";
