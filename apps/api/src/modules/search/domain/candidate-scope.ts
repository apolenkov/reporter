import { normalizeEntityReference } from "./decision-classification/entity-alias-index.js";
import type {
  CandidateContext,
  ResolvedSearchPlan,
  SearchCandidate,
} from "./period-source-selection/report-retrieval.types.js";

/** Corpus coordinates shared by complete candidates and private omission counts. */
export type CandidateScope = Readonly<{
  kind: SearchCandidate["kind"];
  context: Pick<CandidateContext, "authorId" | "periodId" | "stageIds" | "linkedProductIds"> &
    Readonly<{
      subject: Pick<CandidateContext["subject"], "kind" | "id">;
    }>;
}>;

const includesNormalized = (values: readonly string[], candidate: string): boolean =>
  values.some((value) => normalizeEntityReference(value) === normalizeEntityReference(candidate));

const referencesSubject = (
  subject: CandidateScope["context"]["subject"],
  plan: ResolvedSearchPlan,
): boolean =>
  (subject.kind === "product" && plan.productIds.includes(subject.id)) ||
  (subject.kind === "activity" && plan.activityIds.includes(subject.id));

const referencesLinkedProduct = (
  { subject, linkedProductIds }: CandidateScope["context"],
  plan: ResolvedSearchPlan,
): boolean =>
  subject.kind === "activity" && linkedProductIds.some((id) => plan.productIds.includes(id));

const matchesReferences = (candidate: CandidateScope, plan: ResolvedSearchPlan): boolean => {
  const { subject } = candidate.context;
  const linkedProductMatch = referencesLinkedProduct(candidate.context, plan);
  const { linkedActivityMode } = plan.plan.subjects;
  if (linkedActivityMode === "only") return subject.kind === "activity" && linkedProductMatch;
  const directMatch = referencesSubject(subject, plan);
  return linkedActivityMode === "include" ? directMatch || linkedProductMatch : directMatch;
};

const matchesSubject = (candidate: CandidateScope, plan: ResolvedSearchPlan): boolean => {
  const { parentKinds } = plan.plan.subjects;
  if (parentKinds.length > 0 && !parentKinds.includes(candidate.context.subject.kind)) {
    return false;
  }

  const hasReferenceFilter = plan.productIds.length > 0 || plan.activityIds.length > 0;
  return !hasReferenceFilter || matchesReferences(candidate, plan);
};

const matchesStages = (candidate: CandidateScope, plan: ResolvedSearchPlan): boolean =>
  plan.stageIds.length === 0 ||
  plan.stageIds.some((stage) => includesNormalized(candidate.context.stageIds, stage));

export const matchesOccurrenceScope = (
  authorId: string,
  periodId: string,
  plan: ResolvedSearchPlan,
): boolean =>
  plan.authorIds.includes(authorId) &&
  (plan.periodIds.length === 0 || plan.periodIds.includes(periodId));

const matchesRecordKind = (candidate: CandidateScope, plan: ResolvedSearchPlan): boolean =>
  plan.plan.recordKinds.length === 0 || plan.plan.recordKinds.includes(candidate.kind);

export function matchesCandidateScope(
  candidate: CandidateScope,
  plan: ResolvedSearchPlan,
): boolean {
  return (
    matchesOccurrenceScope(candidate.context.authorId, candidate.context.periodId, plan) &&
    matchesSubject(candidate, plan) &&
    matchesStages(candidate, plan) &&
    matchesRecordKind(candidate, plan)
  );
}
