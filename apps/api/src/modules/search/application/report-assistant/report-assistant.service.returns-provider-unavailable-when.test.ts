import { searchPlanSchema } from "@weeklyreport/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { baselineReportAssistantPrompts } from "../../../ai-prompts/application/ai-feature-prompt-catalog.js";
import { OpenAiCompatiblePlannerAdapter } from "../../infrastructure/openai-compatible.adapters.js";
import type { OpenAiCompatibleFetch } from "../../infrastructure/openai-compatible/openai-compatible.transport.js";
import { OpenAiCompatibleTransport } from "../../infrastructure/openai-compatible/openai-compatible.transport.js";
import type { AiRuntimeResolverPort } from "../ai-runtime.resolver.js";
import {
  REPORT_ASSISTANT_REQUEST_DEADLINE_MS,
  ReportAssistantService,
} from "../report-assistant-2/report-assistant.service.js";
import { NOOP_REPORT_ASSISTANT_TELEMETRY } from "../report-assistant-2/report-assistant.telemetry.js";
import { basePlan } from "../report-assistant-2/report-assistant.test-support.js";
import type { ReportSearchRepository } from "../report-assistant-2/report-search.repository.js";
import type { SemanticRetrievalService } from "../semantic-preparation/semantic-retrieval.service.js";
import type {
  CitationRepairInput,
  GroundedAnswer,
  GroundedAnswerInput,
  ReportAssistantAnswerPort,
  ReportAssistantPlannerPort,
  ReportAssistantPlannerRepairPort,
  ReportAssistantResourceGuardPort,
} from "./report-assistant.ports.js";
import {
  PROVIDER_RESPONSE_INCOMPLETE,
  ReportAssistantProviderError,
} from "./report-assistant.ports.js";
import {
  activeLeaseSignal,
  ACTOR_ID,
  citationText,
  type Harness,
  type HarnessOptions,
  occurrence,
  request,
  source,
} from "./report-assistant.service.fixtures.js";

vi.mock("node:timers/promises", async () => {
  const { timersPromisesOnGlobalTimers } =
    await import("../../../../test-utils/test-env/timers-promises-on-global-timers.js");
  return timersPromisesOnGlobalTimers;
});

const createHarness = (plan: unknown, options: HarnessOptions = {}): Harness => {
  const planner = vi.fn<ReportAssistantPlannerPort["plan"]>(() => Promise.resolve(plan));
  const plannerRepair = vi.fn<ReportAssistantPlannerRepairPort["repairPlan"]>(() =>
    Promise.resolve(options.repairedPlan),
  );
  const answerer = vi.fn<ReportAssistantAnswerPort["answer"]>(
    ({ grounding }: GroundedAnswerInput) => {
      const sourceIds = grounding.evidence.map(({ source: citation }) => citation.sourceId);
      return Promise.resolve(
        options.invalidAnswer
          ? {
              answerMarkdown: "Invented [S99]",
              sourceIds: ["S99"],
              insufficientEvidence: false,
              usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
            }
          : {
              answerMarkdown: `Grounded answer ${citationText(sourceIds)}`,
              sourceIds,
              insufficientEvidence: false,
              usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
            },
      );
    },
  );
  const answerRepair = vi.fn<(input: CitationRepairInput) => Promise<GroundedAnswer>>(() => {
    if (!options.repairedAnswer) {
      return Promise.reject(new Error("No repaired answer fixture"));
    }
    return Promise.resolve(options.repairedAnswer);
  });
  const plannerPort =
    options.repairedPlan === undefined
      ? { plan: planner }
      : { plan: planner, repairPlan: plannerRepair };
  const answererPort =
    options.repairedAnswer === undefined
      ? { answer: answerer }
      : { answer: answerer, repairAnswer: answerRepair };
  const resolveActive = vi.fn().mockResolvedValue(
    options.runtimeUnavailable
      ? null
      : {
          revisionId: "runtime-revision",
          planner: plannerPort,
          answerer: answererPort,
          embeddings: {
            embedQuery: vi.fn().mockResolvedValue([1]),
            embedDocuments: vi.fn().mockResolvedValue([]),
          },
          semanticRetrieval: options.semanticRetrieval,
          scope: {
            provider: "runtime-provider",
            embeddingScopeIdentity: "runtime-embedding-identity",
            model: "runtime-embedding",
            inputVersion: "report-assistant/v1",
            dimensions: 1,
          },
          model: options.runtimeModel ?? "mistral-medium-3-5",
        },
  );
  const runtimeResolver = { resolveActive } as unknown as AiRuntimeResolverPort;
  const repository: ReportSearchRepository = {
    getSourceGeneration: vi.fn().mockResolvedValue(0n),
    listSources: vi.fn().mockResolvedValue([source]),
    loadOccurrences: vi
      .fn()
      .mockResolvedValue([occurrence(options.recordText, options.authorName, options)]),
    getAuthorizationSnapshot: vi.fn().mockImplementation(
      // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
      (_actorId: string, reportIds: readonly string[], authorIds: readonly string[]) => ({
        ownSectionReportIds: reportIds,
        sharedProductIdsByAuthor: new Map(
          authorIds.map((authorId) => [authorId, options.sharedProductIds ?? []]),
        ),
      }),
    ),
  };
  return {
    service: new ReportAssistantService(
      repository,
      options.telemetry ?? NOOP_REPORT_ASSISTANT_TELEMETRY,
      runtimeResolver,
      {
        AUTH_JWT_SECRET: "test-jwt-secret-with-at-least-thirty-two-characters",
        REPORT_ASSISTANT_CANDIDATE_LIMIT: 1,
        REPORT_ASSISTANT_EXHAUSTIVE_LIMIT: options.exhaustiveLimit ?? 100,
        REPORT_ASSISTANT_CONTEXT_TOKEN_BUDGET: options.contextTokenBudget ?? 10_000,
      },
      options.resourceGuard ?? permissiveResourceGuard,
    ),
    repository,
    planner,
    plannerRepair,
    answerer,
    answerRepair,
    resolveActive,
  };
};
const permissiveResourceGuard: ReportAssistantResourceGuardPort = {
  acquire: vi.fn().mockResolvedValue({
    kind: "granted",
    lease: { signal: activeLeaseSignal(), release: () => Promise.resolve() },
  }),
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-08-04T12:00:00.000Z"));
});

afterEach(() => vi.useRealTimers());

describe("ReportAssistantService", () => {
  it("returns provider_unavailable when a malformed plan repair finishes after the request deadline", async () => {
    vi.useFakeTimers();
    const leaseSignal = activeLeaseSignal();
    const release = vi.fn().mockResolvedValue(undefined);
    const fetchStarted = Promise.withResolvers<AbortSignal | null | undefined>();
    const fetchResult = Promise.withResolvers<Response>();
    // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
    const fetcher = vi.fn<OpenAiCompatibleFetch>((_input, init) => {
      fetchStarted.resolve(init?.signal);
      return fetchResult.promise;
    });
    const plannerAdapter = new OpenAiCompatiblePlannerAdapter(
      new OpenAiCompatibleTransport({
        baseUrl: "https://provider.example/v1",
        credential: "secret",
        timeoutMs: 60_000,
        fetcher,
      }),
      {
        model: "planner",
        maxTokens: 100,
        prompts: baselineReportAssistantPrompts(),
      },
    );
    const adapterRepair = vi.spyOn(plannerAdapter, "repairPlan");
    const guard: ReportAssistantResourceGuardPort = {
      acquire: vi.fn().mockResolvedValue({
        kind: "granted",
        lease: { signal: leaseSignal, release },
      }),
    };
    const harness = createHarness(
      { unexpected: true },
      { repairedPlan: { unexpected: true }, resourceGuard: guard },
    );
    harness.plannerRepair.mockImplementation((input, signal) =>
      plannerAdapter.repairPlan(input, signal),
    );

    const pending = harness.service.answer(request, ACTOR_ID);
    const fetchSignal = await fetchStarted.promise;
    expect(fetchSignal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(REPORT_ASSISTANT_REQUEST_DEADLINE_MS);
    expect(fetchSignal?.aborted).toBe(true);
    expect(leaseSignal.aborted).toBe(false);
    expect(release).not.toHaveBeenCalled();
    fetchResult.resolve(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                tool_calls: [
                  {
                    function: {
                      name: "search_report_entries",
                      arguments: JSON.stringify({ unexpected: true }),
                    },
                  },
                ],
              },
            },
          ],
          usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );

    await expect(adapterRepair.mock.results[0]?.value).resolves.toEqual({
      unexpected: true,
    });
    await expect(pending).resolves.toEqual({ kind: "provider_unavailable" });
    expect(adapterRepair).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(harness.repository.getSourceGeneration).not.toHaveBeenCalled();
    expect(harness.repository.listSources).not.toHaveBeenCalled();
    expect(harness.repository.loadOccurrences).not.toHaveBeenCalled();
    expect(harness.planner).toHaveBeenCalledOnce();
    expect(harness.plannerRepair).toHaveBeenCalledOnce();
    expect(harness.answerer).not.toHaveBeenCalled();
    expect(harness.answerRepair).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledOnce();
  });

  it("repairs an invalid citation once before returning the grounded answer", async () => {
    const repairedAnswer: GroundedAnswer = {
      answerMarkdown: "Repaired [S1]",
      sourceIds: ["S1"],
      insufficientEvidence: false,
      usage: { promptTokens: 2, completionTokens: 2, totalTokens: 4 },
    };
    const harness = createHarness(basePlan, {
      invalidAnswer: true,
      repairedAnswer,
    });

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toMatchObject({
      kind: "ok",
      answerMarkdown: "Repaired [S1]",
    });
    expect(harness.answerRepair).toHaveBeenCalledOnce();
  });

  it("repairs a confident answer that omits citations", async () => {
    const harness = createHarness(basePlan, {
      repairedAnswer: {
        answerMarkdown: "Repaired [S1]",
        sourceIds: ["S1"],
        insufficientEvidence: false,
        usage: { promptTokens: 2, completionTokens: 2, totalTokens: 4 },
      },
    });
    harness.answerer.mockResolvedValue({
      answerMarkdown: "Unsupported confidence",
      sourceIds: [],
      insufficientEvidence: false,
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
    });

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toMatchObject({
      kind: "ok",
      answerMarkdown: "Repaired [S1]",
    });
    expect(harness.answerRepair).toHaveBeenCalledWith(
      expect.objectContaining({ issues: ["missing_citation"] }),
      expect.any(AbortSignal),
    );
  });

  it("fails closed when citation repair remains confidently uncited", async () => {
    const uncitedAnswer: GroundedAnswer = {
      answerMarkdown: "Still unsupported",
      sourceIds: [],
      insufficientEvidence: false,
      usage: { promptTokens: 2, completionTokens: 2, totalTokens: 4 },
    };
    const harness = createHarness(basePlan, {
      repairedAnswer: uncitedAnswer,
    });
    harness.answerer.mockResolvedValue(uncitedAnswer);

    await expect(harness.service.answer(request, ACTOR_ID)).rejects.toThrow(
      "Grounded answer citation repair failed",
    );
    expect(harness.answerRepair).toHaveBeenCalledOnce();
  });

  it("keeps an uncited insufficient-evidence answer valid", async () => {
    const harness = createHarness(basePlan);
    harness.answerer.mockResolvedValue({
      answerMarkdown: "Insufficient evidence",
      sourceIds: [],
      insufficientEvidence: true,
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
    });

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toMatchObject({
      kind: "ok",
      answerMarkdown: "Insufficient evidence",
      citations: [],
    });
    expect(harness.answerRepair).not.toHaveBeenCalled();
  });

  it("returns semantic_index_pending without exposing a partial answer", async () => {
    const semanticPlan = searchPlanSchema.parse({
      ...basePlan,
      retrieval: { mode: "semantic_ranked", semanticQuery: "release blocker" },
    });
    const retrieval = {
      retrieve: vi.fn().mockResolvedValue({
        kind: "semantic_index_pending",
        missingHashes: ["missing-hash"],
        cache: { hitCount: 0, missCount: 1, readThrough: false },
      }),
    } as unknown as SemanticRetrievalService;
    const harness = createHarness(semanticPlan, {
      semanticRetrieval: retrieval,
    });

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "semantic_index_pending",
    });
    expect(harness.answerer).not.toHaveBeenCalled();
  });

  it("returns ranked semantic answers after complete-set retrieval", async () => {
    const semanticPlan = searchPlanSchema.parse({
      ...basePlan,
      retrieval: { mode: "semantic_ranked", semanticQuery: "release blocker" },
    });
    const retrieval = {
      // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
      retrieve: vi.fn((_query: string, candidates: readonly never[]) => ({
        kind: "ranked" as const,
        candidates: candidates.map((candidate) => ({
          candidate,
          similarity: 0.9,
        })),
        cache: { hitCount: 2, missCount: 0, readThrough: false },
      })),
    } as unknown as SemanticRetrievalService;
    const harness = createHarness(semanticPlan, {
      semanticRetrieval: retrieval,
    });

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toMatchObject({
      kind: "ok",
    });
    expect(harness.answerer).toHaveBeenCalledOnce();
  });

  it("returns oversized instead of silently truncating an exhaustive set", async () => {
    const harness = createHarness(
      {
        ...basePlan,
        output: { ...basePlan.output, exhaustive: true },
      },
      { exhaustiveLimit: 1 },
    );

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "result_set_too_large",
    });
    expect(harness.answerer).not.toHaveBeenCalled();
  });

  it("rejects an oversized semantic set before embedding or ranking work", async () => {
    const semanticRetrieval = {
      retrieve: vi.fn(),
    } as unknown as SemanticRetrievalService;
    const harness = createHarness(
      {
        ...basePlan,
        retrieval: { mode: "semantic_ranked", semanticQuery: "release" },
      },
      { exhaustiveLimit: 1, semanticRetrieval },
    );

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "result_set_too_large",
    });
    expect(semanticRetrieval.retrieve).not.toHaveBeenCalled();
    expect(harness.answerer).not.toHaveBeenCalled();
  });

  it("fails technically when citation repair remains invalid", async () => {
    const harness = createHarness(basePlan, {
      invalidAnswer: true,
      repairedAnswer: {
        answerMarkdown: "Still invented [S99]",
        sourceIds: ["S99"],
        insufficientEvidence: false,
        usage: { promptTokens: 2, completionTokens: 2, totalTokens: 4 },
      },
    });

    await expect(harness.service.answer(request, ACTOR_ID)).rejects.toThrow(
      "Grounded answer citation repair failed",
    );
    expect(harness.answerRepair).toHaveBeenCalledOnce();
  });

  it("propagates provider failures without manufacturing an answer", async () => {
    const harness = createHarness(basePlan);
    const failure = new Error("provider unavailable");
    harness.answerer.mockRejectedValue(failure);

    await expect(harness.service.answer(request, ACTOR_ID)).rejects.toBe(failure);
  });

  it("returns provider_unavailable for an exhausted transient failure", async () => {
    const harness = createHarness(basePlan);
    harness.answerer.mockRejectedValue(
      new ReportAssistantProviderError("answer", new Error("timeout"), {
        statusCode: 503,
        retryable: true,
      }),
    );

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "provider_unavailable",
    });
  });

  it("returns safe retry timing for a provider rate limit", async () => {
    const harness = createHarness(basePlan);
    harness.answerer.mockRejectedValue(
      new ReportAssistantProviderError("answer", new Error("rate_limit_exceeded"), {
        statusCode: 429,
        retryable: true,
        providerCode: "rate_limit_exceeded",
        retryAfterMs: 42_100,
      }),
    );

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "provider_unavailable",
      rateLimit: { retryAfterSeconds: 43 },
    });
  });

  it("returns provider_response_incomplete when the provider cut generation short", async () => {
    const harness = createHarness(basePlan);
    harness.answerer.mockRejectedValue(
      new ReportAssistantProviderError("answer", new Error("length"), {
        statusCode: undefined,
        retryable: false,
        providerCode: PROVIDER_RESPONSE_INCOMPLETE,
      }),
    );

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "provider_response_incomplete",
    });
  });
});
