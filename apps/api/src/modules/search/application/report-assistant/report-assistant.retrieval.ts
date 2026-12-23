import {
  type RecordOmissionSummary,
  type SearchPlan,
  summarizeRecordOmissions,
} from "@weeklyreport/shared";

import { filterCandidates } from "../../domain/candidate-filter.js";
import { projectSectionCandidates } from "../../domain/candidate-projector.js";
import { resolveSearchPlanEntities } from "../../domain/decision-classification/entity-resolver.plan.js";
import type {
  ClarificationSet,
  ResolveSearchPlanInput,
} from "../../domain/decision-classification/entity-resolver.types.js";
import type { SelectableReportSource } from "../../domain/period-source-selection/period-source-selection.js";
import { selectPeriodSources } from "../../domain/period-source-selection/period-source-selection.js";
import type {
  ReportOccurrence,
  ResolvedSearchPlan,
  SearchCandidate,
} from "../../domain/period-source-selection/report-retrieval.types.js";
import { authorizeReportOccurrences } from "../authorized-report-retrieval.js";
import { buildReportAssistantEntityCatalog } from "../report-assistant.catalog.js";
import { summarizeAssistantCoverage } from "../report-assistant.coverage.js";
import {
  type ReportSearchRepository,
  ReportSearchResultSetTooLargeError,
  type ReportSourceOptions,
} from "../report-assistant-2/report-search.repository.js";

type RetrievalClock = Readonly<{ now: Date }>;

type PublishedPeriods = SearchPlan["periods"]["published"];

type CandidateResolutionContext = Pick<
  ResolveSearchPlanInput,
  "actorId" | "resolutionTokens" | "tokenCodec"
> &
  Readonly<{ clock: RetrievalClock; timeZone: string }>;

export type CandidateResolution =
  | Readonly<{
      kind: "resolved";
      plan: ResolvedSearchPlan;
      candidates: readonly SearchCandidate[];
      coverage: RecordOmissionSummary;
    }>
  | Readonly<{ kind: "clarification_required" } & ClarificationSet>
  | Readonly<{ kind: "no_results"; coverage: RecordOmissionSummary }>
  | Readonly<{ kind: "result_set_too_large" }>;

const occurrenceByReport = (
  occurrences: readonly ReportOccurrence[],
): ReadonlyMap<string, ReportOccurrence> =>
  new Map(occurrences.map((occurrence) => [occurrence.reportId, occurrence]));

const projectCandidates = (
  occurrences: readonly ReportOccurrence[],
  sectionScopes: ResolveSearchPlanInput["sectionScopes"],
): readonly SearchCandidate[] => {
  const byReport = occurrenceByReport(occurrences);
  return sectionScopes.flatMap((scope) => {
    const occurrence = byReport.get(scope.reportId);
    return occurrence ? projectSectionCandidates(occurrence, scope) : [];
  });
};

const resolutionInput = (
  plan: SearchPlan,
  retrieval: Awaited<ReturnType<typeof authorizeReportOccurrences>>,
  { actorId, resolutionTokens, tokenCodec }: CandidateResolutionContext,
): ResolveSearchPlanInput => ({
  plan,
  actorId,
  occurrences: retrieval.occurrences,
  sectionScopes: retrieval.sectionScopes,
  catalog: buildReportAssistantEntityCatalog(retrieval),
  resolutionTokens,
  tokenCodec,
});

const publishedSourceOptions = ({
  mode,
  count,
  references,
}: PublishedPeriods): ReportSourceOptions => ({
  publishedMode: mode,
  ...(count !== null ? { publishedCount: count } : {}),
  ...(mode === "named" ? { publishedLabels: references } : {}),
});

type SourceSelection =
  | Readonly<{ kind: "ok"; sources: readonly SelectableReportSource[] }>
  | Readonly<{ kind: "result_set_too_large" }>;

const selectReportSources = async (
  repository: ReportSearchRepository,
  plan: SearchPlan,
  clock: RetrievalClock,
): Promise<SourceSelection> => {
  const publishedOptions = publishedSourceOptions(plan.periods.published);
  try {
    return {
      kind: "ok",
      sources: selectPeriodSources(await repository.listSources(publishedOptions), plan, clock.now),
    };
  } catch (error) {
    if (error instanceof ReportSearchResultSetTooLargeError) {
      return { kind: "result_set_too_large" };
    }
    throw error;
  }
};

const nothingReadable = (): CandidateResolution => ({
  kind: "no_results",
  coverage: summarizeRecordOmissions([]),
});

const matchingCandidates = (
  plan: ResolvedSearchPlan,
  { clock, timeZone }: CandidateResolutionContext,
): CandidateResolution => {
  // Narrow coverage with the same corpus coordinates as candidates.
  const coverage = summarizeAssistantCoverage(plan);

  const candidates = filterCandidates(
    projectCandidates(plan.occurrences, plan.sectionScopes),
    plan,
    { now: clock.now, timeZone },
  );
  return candidates.length === 0
    ? { kind: "no_results", coverage }
    : { kind: "resolved", plan, candidates, coverage };
};

export const resolveReportAssistantCandidates = async (
  repository: ReportSearchRepository,
  plan: SearchPlan,
  context: CandidateResolutionContext,
): Promise<CandidateResolution> => {
  const sourceSelection = await selectReportSources(repository, plan, context.clock);
  if (sourceSelection.kind === "result_set_too_large") {
    return { kind: "result_set_too_large" };
  }
  const occurrences = await repository.loadOccurrences(sourceSelection.sources);
  const authorized = await authorizeReportOccurrences(repository, context.actorId, occurrences);
  if (authorized.occurrences.length === 0) return nothingReadable();

  // Resolve only from readable content. Private buckets never resolve entities.
  const resolved = resolveSearchPlanEntities(resolutionInput(plan, authorized, context));
  if (resolved.kind === "no_results") return nothingReadable();
  if (resolved.kind !== "resolved") return resolved;
  return matchingCandidates(resolved.plan, context);
};
