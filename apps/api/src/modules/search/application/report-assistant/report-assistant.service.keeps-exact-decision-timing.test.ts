import { searchPlanSchema, UNCOUNTED_RECORD_OMISSIONS } from "@weeklyreport/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ReportOccurrence } from "../../domain/period-source-selection/report-retrieval.types.js";
import type { AiRuntimeResolverPort } from "../ai-runtime.resolver.js";
import { ReportAssistantService } from "../report-assistant-2/report-assistant.service.js";
import { NOOP_REPORT_ASSISTANT_TELEMETRY } from "../report-assistant-2/report-assistant.telemetry.js";
import { basePlan } from "../report-assistant-2/report-assistant.test-support.js";
import type { ReportSearchRepository } from "../report-assistant-2/report-search.repository.js";
import { SemanticRetrievalService } from "../semantic-preparation/semantic-retrieval.service.js";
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
  PRODUCT_ID,
  request,
  section,
  SECTION_ID,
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
  it("keeps exact decision timing and grounded grouping consistent across midnight", async () => {
    const beforeMidnight = new Date(2026, 7, 4, 23, 59, 59, 999);
    const afterMidnight = new Date(2026, 7, 5, 0, 0, 0, 1);
    vi.setSystemTime(beforeMidnight);
    const semanticRetrieval = new SemanticRetrievalService(
      {
        embedQuery: () => {
          vi.setSystemTime(afterMidnight);
          return Promise.resolve([1]);
        },
        embedDocuments: () => Promise.reject(new Error("Cache is complete")),
      },
      {
        // Positional contract: a later parameter is the one read, so this slot cannot be dropped.
        findCachedHashes: (_scope, hashes) => Promise.resolve(hashes),
        upsert: () => Promise.reject(new Error("Cache is complete")),
        rank: ({ allowedContentHashes }) =>
          Promise.resolve(
            allowedContentHashes.map((contentHash) => ({
              contentHash,
              similarity: 1,
            })),
          ),
      },
      {
        configurationRevisionId: "runtime-revision",
        scope: {
          provider: "runtime-provider",
          embeddingScopeIdentity: "runtime-embedding-identity",
          model: "runtime-embedding",
          inputVersion: "report-assistant/v1",
          dimensions: 1,
        },
        similarityThreshold: 0.5,
        readThroughLimit: 1,
        enqueuer: {
          enqueue: () => Promise.reject(new Error("Cache is complete")),
        },
      },
    );
    const harness = createHarness(
      searchPlanSchema.parse({
        ...basePlan,
        recordKinds: ["decision"],
        filters: { ...basePlan.filters, decisionTiming: ["due_today"] },
        retrieval: { mode: "semantic_ranked", semanticQuery: "Approval" },
        output: { ...basePlan.output, groupBy: ["decision_timing"] },
      }),
      {
        semanticRetrieval,
        decisions: [
          {
            id: "ef22fe99-c166-4714-8cce-ffeb526b3cc0",
            productId: PRODUCT_ID,
            text: "Approve the release",
            owner: "Own Lead",
            impact: "Release can proceed",
            deadline: new Date(2026, 7, 4, 12),
            resolvedAt: null,
            stageNames: ["Development"],
          },
        ],
      },
    );

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toMatchObject({ kind: "ok" });
    expect(harness.answerer.mock.calls[0]?.[0].grounding.aggregates).toMatchObject({
      totalCount: 1,
      groups: [{ key: "decision_timing:due_today", count: 1 }],
    });
    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "no_results",
      coverage: UNCOUNTED_RECORD_OMISSIONS,
    });
  });

  it("reports what the readable corpus leaves out with an answer and with none", async () => {
    const counted = {
      ...occurrence(),
      recordOmissions: new Map([
        [
          SECTION_ID,
          {
            version: 1 as const,
            buckets: [
              {
                kind: "risk" as const,
                parentKind: "product" as const,
                parentId: PRODUCT_ID,
                stageNames: ["Development"],
                count: 2,
              },
            ],
          },
        ],
      ]),
    };
    const coverage = { risks: 2, decisions: 0, unknown: false };
    const answered = createHarness(basePlan);
    vi.mocked(answered.repository.loadOccurrences).mockResolvedValue([counted]);
    const empty = createHarness({
      ...basePlan,
      recordKinds: ["risk"],
      filters: { ...basePlan.filters, riskSeverities: ["at-risk"] },
    });
    vi.mocked(empty.repository.loadOccurrences).mockResolvedValue([counted]);

    await expect(answered.service.answer(request, ACTOR_ID)).resolves.toMatchObject({
      kind: "ok",
      coverage,
    });
    await expect(empty.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "no_results",
      coverage,
    });
  });

  it.each([
    ["author", {}, { risks: 10, decisions: 7, unknown: false }],
    [
      "product",
      { subjects: { ...basePlan.subjects, productReferences: ["CRM Portal"] } },
      { risks: 5, decisions: 7, unknown: false },
    ],
    [
      "stage",
      { stages: { references: ["Development"] } },
      { risks: 7, decisions: 7, unknown: false },
    ],
    ["kind", { recordKinds: ["decision"] }, { risks: 0, decisions: 7, unknown: false }],
    ["excluded kinds", { recordKinds: ["item"] }, { risks: 0, decisions: 0, unknown: false }],
  ] as const)(
    "narrows omission disclosure by resolved %s scope",
    // Table-driven case: the callback arguments follow the case-tuple positions.
    async (_label, filters, coverage) => {
      const otherProduct = "f0000000-0000-4000-a000-000000000001";
      const foreignSection = "f0000000-0000-4000-a000-000000000002";
      interface BucketSize {
        readonly stage: string;
        readonly count: number;
      }
      const bucket = (
        kind: "risk" | "decision",
        parentId: string,
        { stage, count }: BucketSize,
      ) => ({
        kind,
        parentKind: "product" as const,
        parentId,
        stageNames: [stage],
        count,
      });
      const counted: ReportOccurrence = {
        ...occurrence(),
        sections: [
          section(),
          {
            ...section("Foreign item", FOREIGN_AUTHOR_ID, "Foreign Lead"),
            reportSectionId: foreignSection,
          },
        ],
        recordOmissions: new Map([
          [
            SECTION_ID,
            {
              version: 1,
              buckets: [
                bucket("risk", PRODUCT_ID, { stage: "Development", count: 2 }),
                bucket("risk", PRODUCT_ID, { stage: "Testing", count: 3 }),
                bucket("risk", otherProduct, { stage: "Development", count: 5 }),
                bucket("decision", PRODUCT_ID, { stage: "Development", count: 7 }),
              ],
            },
          ],
          [
            foreignSection,
            {
              version: 1,
              buckets: [bucket("risk", PRODUCT_ID, { stage: "Development", count: 11 })],
            },
          ],
        ]),
      };
      const harness = createHarness(searchPlanSchema.parse({ ...basePlan, ...filters }), {
        sharedProductIds: [PRODUCT_ID],
      });
      vi.mocked(harness.repository.loadOccurrences).mockResolvedValue([counted]);
      await expect(harness.service.answer(request, ACTOR_ID)).resolves.toMatchObject({ coverage });
    },
  );

  it("does not resolve a private-only Product or embed an empty exact corpus", async () => {
    const privateProduct = "f0000000-0000-4000-a000-000000000001";
    const retrieve = vi.fn();
    const harness = createHarness(
      {
        ...basePlan,
        subjects: { ...basePlan.subjects, productReferences: [privateProduct] },
        retrieval: { mode: "semantic_ranked", semanticQuery: "Private work" },
      },
      {
        semanticRetrieval: { retrieve } as unknown as SemanticRetrievalService,
      },
    );
    vi.mocked(harness.repository.loadOccurrences).mockResolvedValue([
      {
        ...occurrence(),
        recordOmissions: new Map([
          [
            SECTION_ID,
            {
              version: 1,
              buckets: [
                {
                  kind: "risk",
                  parentKind: "product",
                  parentId: privateProduct,
                  stageNames: ["Development"],
                  count: 9,
                },
              ],
            },
          ],
        ]),
      },
    ]);
    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "no_results",
      coverage: { risks: 0, decisions: 0, unknown: false },
    });
    expect(retrieve).not.toHaveBeenCalled();
    expect(harness.answerer).not.toHaveBeenCalled();
  });

  it("returns no results instead of broadening an incompatible record filter", async () => {
    const harness = createHarness({
      ...basePlan,
      recordKinds: ["risk"],
      filters: { ...basePlan.filters, riskSeverities: ["at-risk"] },
    });

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "no_results",
      coverage: UNCOUNTED_RECORD_OMISSIONS,
    });
    expect(harness.answerer).not.toHaveBeenCalled();
  });

  it("returns clarification before answering an ambiguous accessible author", async () => {
    const ambiguousPlan = searchPlanSchema.parse({
      ...basePlan,
      authors: {
        mode: "selected",
        references: ["Same Lead"],
        includeSelf: false,
      },
    });
    const harness = createHarness(ambiguousPlan, {
      authorName: "Same Lead",
      additionalSections: [section("Foreign release", FOREIGN_AUTHOR_ID, "Same Lead")],
      sharedProductIds: [PRODUCT_ID],
    });

    await expect(harness.service.answer(request, ACTOR_ID)).resolves.toMatchObject({
      kind: "clarification_required",
    });
    expect(harness.answerer).not.toHaveBeenCalled();
  });

  it("repairs one invalid plan and returns invalid_plan after a second failure", async () => {
    const repaired = createHarness({ unexpected: true }, { repairedPlan: basePlan });
    await expect(repaired.service.answer(request, ACTOR_ID)).resolves.toMatchObject({
      kind: "ok",
    });
    expect(repaired.plannerRepair).toHaveBeenCalledOnce();

    const failed = createHarness({ unexpected: true }, { repairedPlan: { unexpected: true } });
    await expect(failed.service.answer(request, ACTOR_ID)).resolves.toEqual({
      kind: "invalid_plan",
    });
    expect(failed.plannerRepair).toHaveBeenCalledOnce();
  });

  it("returns resource_limited when a malformed plan repair finishes after lease loss", async () => {
    const leaseController = new AbortController();
    const release = vi.fn().mockResolvedValue(undefined);
    const repairStarted = Promise.withResolvers<undefined>();
    const repairResult = Promise.withResolvers<unknown>();
    const guard: ReportAssistantResourceGuardPort = {
      acquire: vi.fn().mockResolvedValue({
        kind: "granted",
        lease: { signal: leaseController.signal, release },
      }),
    };
    const harness = createHarness(
      { unexpected: true },
      { repairedPlan: { unexpected: true }, resourceGuard: guard },
    );
    harness.plannerRepair.mockImplementation(() => {
      repairStarted.resolve(undefined);
      return repairResult.promise;
    });

    const pending = harness.service.answer(request, ACTOR_ID);
    await repairStarted.promise;
    expect(release).not.toHaveBeenCalled();
    leaseController.abort(new Error("lease lost"));
    repairResult.resolve({ unexpected: true });

    await expect(pending).resolves.toEqual({
      kind: "resource_limited",
      retryAfterSeconds: 1,
    });
    expect(harness.repository.getSourceGeneration).not.toHaveBeenCalled();
    expect(harness.repository.listSources).not.toHaveBeenCalled();
    expect(harness.repository.loadOccurrences).not.toHaveBeenCalled();
    expect(harness.planner).toHaveBeenCalledOnce();
    expect(harness.plannerRepair).toHaveBeenCalledOnce();
    expect(harness.answerer).not.toHaveBeenCalled();
    expect(harness.answerRepair).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledOnce();
  });
});
