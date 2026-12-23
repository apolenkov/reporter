import { Inject, Injectable } from "@nestjs/common";
import {
  type ReportAssistantOutcome,
  type ReportAssistantRequest,
  reportAssistantRequestSchema,
  type SearchPlan,
} from "@weeklyreport/shared";

import { ENV_CONFIG } from "../../../../infrastructure/config/config.module.js";
import type { EnvConfig } from "../../../../infrastructure/config/env.schema.js";
import { ReportAssistantResourceGuard } from "../../../../infrastructure/throttler/report-assistant-resource-guard.js";
import { buildGroundingBundle } from "../../domain/context-builder.js";
import type { ClarificationTokenCodec } from "../../domain/decision-classification/entity-resolver.types.js";
import { ReportSearchPrismaRepository } from "../../infrastructure/report-search/report-search.prisma-repository.js";
import {
  AiRuntimeResolver,
  type AiRuntimeResolverPort,
  type AiRuntimeSnapshot,
} from "../ai-runtime.resolver.js";
import { createClarificationTokenCodec } from "../clarification-token.js";
import {
  type CandidatePreparation,
  prepareReportAssistantCandidates,
} from "../report-assistant.candidate-preparation.js";
import {
  type AnswerAttempt,
  type AnswerPort,
  answerWithCitationRepair,
  planWithOneRepair,
} from "../report-assistant/report-assistant.orchestration.js";
import {
  type GroundedAnswerInput,
  type ReportAssistantResourceGuardPort,
  type ReportAssistantResourceLease,
} from "../report-assistant/report-assistant.ports.js";
import {
  type AssistantExecution,
  assistantOutcome,
  completeExecution,
  createReportAssistantClock,
  failureOutcome,
  type ReportAssistantClock,
  type ReportAssistantConfig,
  resolveReportAssistantTimeZone,
} from "../report-assistant/report-assistant.runtime.js";
import type { SemanticRetrievalService } from "../semantic-preparation/semantic-retrieval.service.js";
import {
  EMPTY_REPORT_ASSISTANT_TRACE,
  NOOP_REPORT_ASSISTANT_TELEMETRY,
  REPORT_ASSISTANT_TELEMETRY,
  type ReportAssistantTelemetry,
  type ReportAssistantTrace,
} from "./report-assistant.telemetry.js";
import type { ReportSearchRepository } from "./report-search.repository.js";

// The Lead gets an answer or a clear outcome inside this bound, whatever the
// per-call provider timeout allows (planner + answer + repairs add up).
export const REPORT_ASSISTANT_REQUEST_DEADLINE_MS = 12_000;

type ReadyCandidatePreparation = Extract<CandidatePreparation, { kind: "ready" }>;

type AssistantTurn = Readonly<{
  request: ReportAssistantRequest;
  actorId: string;
  signal: AbortSignal;
  clock: ReportAssistantClock;
}>;

type AnsweringModel = Readonly<{
  answerer: AnswerPort;
  model: string;
}>;

type TelemetrySample = Readonly<{
  outcomeKind: string;
  trace: ReportAssistantTrace;
  model: string;
}>;

function completeGrounded(
  preparation: ReadyCandidatePreparation,
  { answer, citations, repaired }: AnswerAttempt,
  {
    evidenceCount,
    truncated,
    model,
  }: Readonly<{ evidenceCount: number; truncated: boolean; model: string }>,
): AssistantExecution {
  return completeExecution(
    {
      kind: "ok",
      answerMarkdown: answer.answerMarkdown,
      citations: [...citations],
      coverage: preparation.coverage,
      metadata: { truncated, insufficientEvidence: answer.insufficientEvidence },
    },
    {
      ...preparation.trace,
      evidenceCount,
      citationRepairCount: Number(repaired),
      usage: answer.usage,
    },
    model,
  );
}

@Injectable()
export class ReportAssistantService {
  private readonly tokenCodec: ClarificationTokenCodec;
  private readonly config: ReportAssistantConfig;
  private readonly clock: ReportAssistantClock;

  constructor(
    @Inject(ReportSearchPrismaRepository)
    private readonly repository: ReportSearchRepository,
    @Inject(REPORT_ASSISTANT_TELEMETRY)
    private readonly telemetry: ReportAssistantTelemetry = NOOP_REPORT_ASSISTANT_TELEMETRY,
    @Inject(AiRuntimeResolver)
    private readonly runtimeResolver: AiRuntimeResolverPort,
    @Inject(ENV_CONFIG)
    env: Pick<
      EnvConfig,
      | "AUTH_JWT_SECRET"
      | "REPORT_ASSISTANT_CANDIDATE_LIMIT"
      | "REPORT_ASSISTANT_EXHAUSTIVE_LIMIT"
      | "REPORT_ASSISTANT_CONTEXT_TOKEN_BUDGET"
    >,
    @Inject(ReportAssistantResourceGuard)
    private readonly resourceGuard: ReportAssistantResourceGuardPort,
  ) {
    this.tokenCodec = createClarificationTokenCodec({
      AUTH_JWT_SECRET: env.AUTH_JWT_SECRET,
    });
    this.config = {
      candidateLimit: env.REPORT_ASSISTANT_CANDIDATE_LIMIT,
      exhaustiveLimit: env.REPORT_ASSISTANT_EXHAUSTIVE_LIMIT,
      contextTokenBudget: env.REPORT_ASSISTANT_CONTEXT_TOKEN_BUDGET,
      model: "active-provider",
      timeZone: resolveReportAssistantTimeZone(),
    };
    this.clock = createReportAssistantClock();
  }

  async answer(request: ReportAssistantRequest, actorId: string): Promise<ReportAssistantOutcome> {
    const startedAt = Date.now();
    const resource = await this.resourceGuard.acquire(actorId);
    if (resource.kind === "denied") {
      return assistantOutcome({
        kind: "resource_limited",
        retryAfterSeconds: resource.retryAfterSeconds,
      });
    }
    return this.answerUnderLease(request, actorId, { lease: resource.lease, startedAt });
  }

  private async answerUnderLease(
    request: ReportAssistantRequest,
    actorId: string,
    { lease, startedAt }: Readonly<{ lease: ReportAssistantResourceLease; startedAt: number }>,
  ): Promise<ReportAssistantOutcome> {
    const deadline = new AbortController();
    const deadlineTimer = setTimeout(() => {
      deadline.abort();
    }, REPORT_ASSISTANT_REQUEST_DEADLINE_MS);
    try {
      const execution = await this.answerInternal(
        request,
        actorId,
        AbortSignal.any([lease.signal, deadline.signal]),
      );
      lease.signal.throwIfAborted();
      const { trace, model } = execution;
      this.recordTelemetry({ outcomeKind: execution.outcome.kind, trace, model }, startedAt);
      return execution.outcome;
    } catch (error) {
      const signals = { lease: lease.signal, deadline: deadline.signal };
      return this.recordFailure(error, signals, startedAt);
    } finally {
      clearTimeout(deadlineTimer);
      await lease.release();
    }
  }

  private recordFailure(
    error: unknown,
    signals: Readonly<{ lease: AbortSignal; deadline: AbortSignal }>,
    startedAt: number,
  ): ReportAssistantOutcome {
    const failure = failureOutcome(error, signals);
    const unfinished = { trace: EMPTY_REPORT_ASSISTANT_TRACE, model: this.config.model };
    if (failure) {
      this.recordTelemetry({ ...unfinished, outcomeKind: failure.kind }, startedAt);
      return failure;
    }
    this.recordTelemetry({ ...unfinished, outcomeKind: "error" }, startedAt);
    throw error;
  }

  private async answerInternal(
    request: ReportAssistantRequest,
    actorId: string,
    signal: AbortSignal,
  ): Promise<AssistantExecution> {
    signal.throwIfAborted();
    const clock = { now: this.clock.now };
    const parsedRequest = reportAssistantRequestSchema.parse(request);
    const runtime = await this.runtimeResolver.resolveActive();
    signal.throwIfAborted();
    if (!runtime) {
      return completeExecution(
        { kind: "ai_not_configured" },
        EMPTY_REPORT_ASSISTANT_TRACE,
        this.config.model,
      );
    }
    return this.answerWithRuntime(runtime, { request: parsedRequest, actorId, signal, clock });
  }

  private async answerWithRuntime(
    runtime: AiRuntimeSnapshot,
    turn: AssistantTurn,
  ): Promise<AssistantExecution> {
    const { planner, answerer, model, semanticRetrieval } = runtime;
    const { request, signal, clock } = turn;
    const planAttempt = await planWithOneRepair(
      planner,
      { question: request.question, now: clock.now, timeZone: this.config.timeZone },
      signal,
    );
    const plannerRepairCount = Number(planAttempt.repaired);
    if (!planAttempt.parsed.success) {
      return completeExecution(
        { kind: "invalid_plan" },
        { ...EMPTY_REPORT_ASSISTANT_TRACE, plannerRepairCount },
        model,
      );
    }
    const plan = planAttempt.parsed.data;
    const retrieval = { plannerRepairCount, semanticRetrieval };
    const preparation = await this.prepareCandidates(plan, turn, retrieval);
    if (preparation.kind === "terminal") {
      return completeExecution(preparation.outcome, preparation.trace, model);
    }
    return this.answerGroundedCandidates(preparation, turn, { answerer, model });
  }

  private prepareCandidates(
    plan: SearchPlan,
    { request, actorId, signal, clock }: AssistantTurn,
    {
      plannerRepairCount,
      semanticRetrieval,
    }: Readonly<{ plannerRepairCount: number; semanticRetrieval: SemanticRetrievalService }>,
  ): Promise<CandidatePreparation> {
    return prepareReportAssistantCandidates({
      plan,
      actorId,
      resolutionTokens: request.resolutionTokens,
      trace: { ...EMPTY_REPORT_ASSISTANT_TRACE, mode: plan.retrieval.mode, plannerRepairCount },
      signal,
      dependencies: {
        repository: this.repository,
        tokenCodec: this.tokenCodec,
        clock,
        semanticRetrieval,
        timeZone: this.config.timeZone,
        candidateLimits: {
          candidateLimit: this.config.candidateLimit,
          exhaustiveLimit: this.config.exhaustiveLimit,
        },
      },
    });
  }

  private async answerGroundedCandidates(
    preparation: ReadyCandidatePreparation,
    { request, signal, clock }: AssistantTurn,
    { answerer, model }: AnsweringModel,
  ): Promise<AssistantExecution> {
    signal.throwIfAborted();
    const grounding = buildGroundingBundle(preparation.sorted, preparation.plan, {
      contextTokenBudget: this.config.contextTokenBudget,
      classificationContext: { now: clock.now, timeZone: this.config.timeZone },
      evidenceCandidates: preparation.limited.candidates,
    });
    const truncated = grounding.truncated || preparation.limited.truncated;
    const answered = await answerWithCitationRepair(
      answerer,
      {
        question: request.question,
        grounding: { ...grounding, truncated },
      } satisfies GroundedAnswerInput,
      signal,
    );
    return completeGrounded(preparation, answered, {
      evidenceCount: grounding.evidence.length,
      truncated,
      model,
    });
  }

  private recordTelemetry({ outcomeKind, trace, model }: TelemetrySample, startedAt: number): void {
    this.telemetry.record({
      outcome: outcomeKind,
      latencyMs: Math.max(0, Date.now() - startedAt),
      model,
      trace,
    });
  }
}
