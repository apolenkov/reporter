import { type SearchPlan, searchPlanSchema, type SourceCitation } from "@weeklyreport/shared";

import { validateGroundedAnswerCitations } from "../../domain/citation-validator.js";
import type { SearchCandidate } from "../../domain/period-source-selection/report-retrieval.types.js";
import type {
  SemanticCacheState,
  SemanticRetrievalService,
} from "../semantic-preparation/semantic-retrieval.service.js";
import type {
  CitationRepairInput,
  GroundedAnswer,
  GroundedAnswerInput,
  PlannerInput,
  PlannerRepairInput,
  ReportAssistantAnswerPort,
  ReportAssistantCitationRepairPort,
  ReportAssistantPlannerPort,
  ReportAssistantPlannerRepairPort,
} from "./report-assistant.ports.js";

export type PlannerPort = ReportAssistantPlannerPort & Partial<ReportAssistantPlannerRepairPort>;
export type AnswerPort = ReportAssistantAnswerPort & Partial<ReportAssistantCitationRepairPort>;

type ParsedPlan = ReturnType<typeof searchPlanSchema.safeParse>;

export type PlanAttempt = Readonly<{
  parsed: ParsedPlan;
  repaired: boolean;
}>;

export const planWithOneRepair = async (
  planner: PlannerPort,
  input: PlannerInput,
  signal?: AbortSignal,
): Promise<PlanAttempt> => {
  signal?.throwIfAborted();
  const rawPlan = await planner.plan(input, signal);
  signal?.throwIfAborted();
  const parsedPlan = searchPlanSchema.safeParse(rawPlan);
  if (parsedPlan.success || !planner.repairPlan) {
    return { parsed: parsedPlan, repaired: false };
  }
  const repairInput: PlannerRepairInput = {
    original: input,
    previousArguments: rawPlan,
    issues: parsedPlan.error.issues.map(({ path, code }) => ({
      path: path.filter(
        (part): part is string | number => typeof part === "string" || typeof part === "number",
      ),
      code,
    })),
  };
  const repairedPlan = await planner.repairPlan(repairInput, signal);
  signal?.throwIfAborted();
  return { parsed: searchPlanSchema.safeParse(repairedPlan), repaired: true };
};

export type RankedCandidates = Readonly<{
  kind: "ranked";
  candidates: readonly SearchCandidate[];
  scores: ReadonlyMap<string, number>;
  cache: SemanticCacheState;
}>;

export type SemanticRanking =
  | RankedCandidates
  | Readonly<{ kind: "semantic_index_pending"; cache: SemanticCacheState }>
  | Readonly<{ kind: "no_results"; cache: SemanticCacheState }>;

interface SemanticSearchScope {
  readonly candidates: readonly SearchCandidate[];
  readonly signal?: AbortSignal | undefined;
}

export const semanticCandidates = async (
  retrieval: SemanticRetrievalService | undefined,
  query: string,
  { candidates, signal }: SemanticSearchScope,
): Promise<SemanticRanking> => {
  if (!retrieval) throw new Error("Semantic retrieval is not configured");
  signal?.throwIfAborted();
  const result = await retrieval.retrieve(query, candidates, signal);
  signal?.throwIfAborted();
  if (result.kind !== "ranked") {
    return { kind: result.kind, cache: result.cache };
  }
  return {
    kind: "ranked",
    candidates: result.candidates.map(({ candidate }) => candidate),
    scores: new Map(
      result.candidates.map(({ candidate, similarity }) => [
        candidate.identity.occurrenceId,
        similarity,
      ]),
    ),
    cache: result.cache,
  };
};

export type AnswerAttempt = Readonly<{
  answer: GroundedAnswer;
  citations: readonly SourceCitation[];
  repaired: boolean;
}>;

type RejectedAnswer = Omit<CitationRepairInput, "allowedSourceIds">;

const repairCitations = async (
  answerer: AnswerPort,
  { original, previousAnswer, issues }: RejectedAnswer,
  signal?: AbortSignal,
): Promise<AnswerAttempt> => {
  if (!answerer.repairAnswer) {
    throw new Error("Grounded answer citation repair is not configured");
  }
  const repaired = await answerer.repairAnswer(
    {
      original,
      previousAnswer,
      allowedSourceIds: original.grounding.evidence.map(({ source }) => source.sourceId),
      issues,
    },
    signal,
  );
  signal?.throwIfAborted();
  const repairedValidation = validateGroundedAnswerCitations(repaired, original.grounding);
  if (repairedValidation.kind !== "valid") {
    throw new Error("Grounded answer citation repair failed");
  }
  return {
    answer: repaired,
    citations: repairedValidation.citations,
    repaired: true,
  };
};

export const answerWithCitationRepair = async (
  answerer: AnswerPort,
  input: GroundedAnswerInput,
  signal?: AbortSignal,
): Promise<AnswerAttempt> => {
  signal?.throwIfAborted();
  const answer = await answerer.answer(input, signal);
  signal?.throwIfAborted();
  const validation = validateGroundedAnswerCitations(answer, input.grounding);
  if (validation.kind === "valid") {
    return { answer, citations: validation.citations, repaired: false };
  }
  return repairCitations(
    answerer,
    { original: input, previousAnswer: answer, issues: validation.issues },
    signal,
  );
};

export const semanticQuery = (plan: SearchPlan): string => {
  if (plan.retrieval.semanticQuery === null) {
    throw new Error("Semantic retrieval requires a semantic query");
  }
  return plan.retrieval.semanticQuery;
};
