import { rejectWith } from "@weeklyreport/shared/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { OpenAiCompatibleFetch } from "../../infrastructure/openai-compatible/openai-compatible.transport.js";
import { OpenAiCompatibleTransport } from "../../infrastructure/openai-compatible/openai-compatible.transport.js";
import type { AiRuntimeResolverPort } from "../ai-runtime.resolver.js";
import { ReportAssistantService } from "../report-assistant-2/report-assistant.service.js";
import { NOOP_REPORT_ASSISTANT_TELEMETRY } from "../report-assistant-2/report-assistant.telemetry.js";
import { basePlan } from "../report-assistant-2/report-assistant.test-support.js";
import type { ReportSearchRepository } from "../report-assistant-2/report-search.repository.js";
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
  activeLeaseSignal,
  ACTOR_ID,
  citationText,
  FOREIGN_AUTHOR_ID,
  type Harness,
  type HarnessOptions,
  occurrence,
  parsedActivities,
  PRODUCT_ID,
  request,
  section,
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
  it.each([
    ["Weekly customer duty", "Weekly customer duty"],
    ["Weekly customer duty", "  weekly CUSTOMER duty  "],
    ["Weekly customer duty", "Customer duty"],
    [null, "Customer duty"],
    [undefined, "Customer duty"],
  ])("resolves own live activity title %j by %j", async (titleOverride, reference) => {
    const activities = parsedActivities([
      {
        activityId: "00000001-0000-4000-8000-000000000000",
        activityName: "Customer duty",
        titleOverride,
        status: "green",
        note: "Owned weekly note",
        jiraAccounts: [],
      },
    ]);
    const harness = createHarness(
      {
        ...basePlan,
        subjects: { ...basePlan.subjects, activityReferences: [reference] },
        recordKinds: ["activity_status"],
      },
      { activities },
    );

    const outcome = await harness.service.answer(request, ACTOR_ID);

    expect(outcome.kind).toBe("ok");
    expect(harness.answerer).toHaveBeenCalledOnce();
    expect(harness.answerer.mock.calls[0]?.[0].grounding.aggregates.totalCount).toBe(1);
    expect(
      harness.answerer.mock.calls[0]?.[0].grounding.evidence.map(({ record }) => record.kind),
    ).toEqual(["activity_status"]);
  });

  it("does not resolve a foreign weekly Activity title through shared-product access", async () => {
    const foreign = {
      ...section("Foreign product item", FOREIGN_AUTHOR_ID, "Foreign Lead"),
      reportSectionId: "00000002-0000-4000-8000-000000000000",
      activities: parsedActivities([
        {
          activityId: "00000003-0000-4000-8000-000000000000",
          activityName: "Private duty",
          titleOverride: "Foreign weekly private title",
          status: "green",
          note: "Foreign private note",
          jiraAccounts: [],
        },
      ]),
    };
    const harness = createHarness(
      {
        ...basePlan,
        authors: { mode: "all_visible", references: [], includeSelf: true },
        subjects: {
          ...basePlan.subjects,
          activityReferences: ["Foreign weekly private title"],
        },
        recordKinds: ["activity_status"],
      },
      { additionalSections: [foreign], sharedProductIds: [PRODUCT_ID] },
    );

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "no_results",
      coverage: { risks: 0, decisions: 0, unknown: false },
    });
    expect(harness.answerer).not.toHaveBeenCalled();
  });

  it.each([
    [1000, "result_set_too_large"],
    [10_000, "ok"],
  ] as const)(
    "enforces the configured aggregate context budget %i",
    async (contextTokenBudget, kind) => {
      const activities = parsedActivities(
        Array.from({ length: 40 }, (_, index) => ({
          activityId: `${String(index + 1).padStart(8, "0")}-0000-4000-8000-000000000000`,
          activityName: `Activity ${index}: ${"x".repeat(170)}`,
          status: "green",
          note: "Own activity result",
          jiraAccounts: [],
        })),
      );
      const release = vi.fn().mockResolvedValue(undefined);
      const resourceGuard: ReportAssistantResourceGuardPort = {
        acquire: vi.fn().mockResolvedValue({
          kind: "granted",
          lease: { signal: activeLeaseSignal(), release },
        }),
      };
      const harness = createHarness(
        {
          ...basePlan,
          recordKinds: ["activity_status"],
          output: { ...basePlan.output, groupBy: ["subject"] },
        },
        { activities, contextTokenBudget, resourceGuard },
      );

      expect((await harness.service.answer(request, ACTOR_ID)).kind).toBe(kind);
      expect(release).toHaveBeenCalledOnce();
      expect(harness.answerRepair).not.toHaveBeenCalled();
      if (kind === "result_set_too_large") {
        expect(harness.answerer).not.toHaveBeenCalled();
      } else {
        expect(harness.answerer).toHaveBeenCalledOnce();
        const grounding = harness.answerer.mock.calls[0]?.[0].grounding;
        expect(grounding?.aggregates.totalCount).toBe(40);
        expect(grounding?.aggregates.groups).toHaveLength(40);
        expect(grounding?.estimatedTokens).toBeLessThanOrEqual(contextTokenBudget);
      }
    },
  );

  it("releases a lost lease during provider backoff without a second fetch", async () => {
    vi.useFakeTimers();
    const leaseController = new AbortController();
    const release = vi.fn().mockResolvedValue(undefined);
    const fetcher = vi.fn<OpenAiCompatibleFetch>().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: "rate_limit_exceeded" } }), {
        status: 429,
        headers: { "retry-after": "2" },
      }),
    );
    const transport = new OpenAiCompatibleTransport({
      baseUrl: "https://provider.example/v1",
      credential: "secret",
      timeoutMs: 60_000,
      fetcher,
    });
    const guard: ReportAssistantResourceGuardPort = {
      acquire: vi.fn().mockResolvedValue({
        kind: "granted",
        lease: { signal: leaseController.signal, release },
      }),
    };
    const harness = createHarness(basePlan, { resourceGuard: guard });
    // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
    harness.planner.mockImplementation((_input, signal) =>
      transport
        .chat({ model: "planner", maxTokens: 10, messages: [] }, "planner", signal)
        .then(() => basePlan),
    );
    const pending = harness.service.answer(request, ACTOR_ID);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(release).not.toHaveBeenCalled();

    leaseController.abort(new Error("lease lost"));
    await vi.advanceTimersByTimeAsync(0);

    expect(release).toHaveBeenCalledOnce();
    await expect(pending).resolves.toEqual({
      kind: "resource_limited",
      retryAfterSeconds: 1,
    });
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(harness.answerer).not.toHaveBeenCalled();
  });

  it("returns a typed resource-limited outcome and does no assistant work", async () => {
    const release = vi.fn().mockResolvedValue(undefined);
    const guard: ReportAssistantResourceGuardPort = {
      acquire: vi.fn().mockResolvedValue({
        kind: "denied",
        reason: "concurrency",
        retryAfterSeconds: 120,
      }),
    };
    const harness = createHarness(basePlan, { resourceGuard: guard });

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "resource_limited",
      retryAfterSeconds: 120,
    });
    expect(harness.planner).not.toHaveBeenCalled();
    expect(release).not.toHaveBeenCalled();
  });

  it("releases the authenticated-user lease when execution fails", async () => {
    const release = vi.fn().mockResolvedValue(undefined);
    const guard: ReportAssistantResourceGuardPort = {
      acquire: vi.fn().mockResolvedValue({
        kind: "granted",
        lease: { signal: activeLeaseSignal(), release },
      }),
    };
    const harness = createHarness(basePlan, { resourceGuard: guard });
    harness.planner.mockRejectedValueOnce(new Error("planner failed"));

    await expect(harness.service.answer(request, ACTOR_ID)).rejects.toThrow("planner failed");
    expect(release).toHaveBeenCalledOnce();
  });

  it("aborts an in-flight provider fetch and returns resource_limited when its lease is lost", async () => {
    const leaseController = new AbortController();
    const release = vi.fn().mockResolvedValue(undefined);
    let markFetchStarted: (() => void) | undefined;
    const fetchStarted = new Promise<void>((resolve) => {
      markFetchStarted = resolve;
    });
    // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
    const fetcher = vi.fn<OpenAiCompatibleFetch>((_input, init) => {
      const providerSignal = init?.signal;
      if (!providerSignal) {
        return Promise.reject(new Error("provider fetch signal is required"));
      }
      markFetchStarted?.();
      return new Promise<Response>((resolve) => {
        providerSignal.addEventListener(
          "abort",
          () => {
            resolve(rejectWith(providerSignal.reason));
          },
          {
            once: true,
          },
        );
      });
    });
    const transport = new OpenAiCompatibleTransport({
      baseUrl: "https://provider.example/v1",
      credential: "secret",
      timeoutMs: 60_000,
      fetcher,
    });
    const guard: ReportAssistantResourceGuardPort = {
      acquire: vi.fn().mockResolvedValue({
        kind: "granted",
        lease: { signal: leaseController.signal, release },
      }),
    };
    const harness = createHarness(basePlan, { resourceGuard: guard });
    // Mock mirrors the real call signature; the unused parameter keeps the rest in position.
    harness.planner.mockImplementation((_input, signal) =>
      transport
        .chat({ model: "planner", maxTokens: 10, messages: [] }, "planner", signal)
        .then(() => basePlan),
    );

    const pending = harness.service.answer(request, ACTOR_ID);
    await fetchStarted;
    leaseController.abort(new Error("lease lost"));

    await expect(pending).resolves.toEqual({
      kind: "resource_limited",
      retryAfterSeconds: 1,
    });
    expect(fetcher.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    expect(fetcher).toHaveBeenCalledOnce();
    expect(harness.answerer).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledOnce();
  });

  it("returns ai_not_configured before planner or retrieval work", async () => {
    const harness = createHarness(basePlan, { runtimeUnavailable: true });

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "ai_not_configured",
    });
    expect(harness.resolveActive).toHaveBeenCalledOnce();
    expect(harness.planner).not.toHaveBeenCalled();
  });

  it("uses one active runtime snapshot and its model identity for the request", async () => {
    const harness = createHarness(basePlan, {
      runtimeModel: "custom-openai-compatible:answer-1",
    });

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toMatchObject({
      kind: "ok",
    });

    expect(harness.resolveActive).toHaveBeenCalledOnce();
    expect(harness.planner).toHaveBeenCalledOnce();
    expect(harness.answerer).toHaveBeenCalledOnce();
  });

  it("grounds count answers on complete exact-kind aggregates before limiting evidence", async () => {
    const harness = createHarness({
      ...basePlan,
      recordKinds: ["item", "risk"],
      output: {
        ...basePlan.output,
        mode: "count",
        groupBy: [],
        requestedLimit: 1,
      },
    });

    const result = await harness.service.answer(request, ACTOR_ID);

    expect(result).toMatchObject({
      kind: "ok",
      metadata: { truncated: true, insufficientEvidence: false },
    });
    const answerInput = harness.answerer.mock.calls[0]?.[0];
    expect(answerInput?.grounding.aggregates).toMatchObject({
      totalCount: 2,
      byKind: [
        { key: "item", count: 1 },
        { key: "risk", count: 1 },
      ],
    });
    expect(answerInput?.grounding.evidence[0]?.source.recordKind).toBe("item");
  });

  it("passes comparison grouping to the grounded answerer", async () => {
    const harness = createHarness({
      ...basePlan,
      recordKinds: ["item", "risk"],
      output: { ...basePlan.output, mode: "comparison", groupBy: ["author"] },
    });

    await harness.service.answer(request, ACTOR_ID);

    const answerInput = harness.answerer.mock.calls[0]?.[0];
    expect(answerInput?.grounding.aggregates.groups).toEqual([
      { key: "author:Own Lead", count: 2 },
    ]);
  });
});
