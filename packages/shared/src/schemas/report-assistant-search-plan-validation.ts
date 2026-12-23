import type { z } from "zod";

import type { SearchPlanBase } from "./report-assistant-search-plan/report-assistant-search-plan.js";

const semanticRecordKinds = new Set(["item", "risk", "decision", "activity_status"]);
const statusRecordKinds = new Set(["product_status", "stage_status", "activity_status"]);
const DASHES = /[‐‑‒–—―−]/gu;
const WHITESPACE = /\s+/gu;

/** Normalizes an assistant search reference for exact, locale-independent matching. */
export const normalizeEntityReference = (value: string): string =>
  value.normalize("NFKC").replaceAll(DASHES, "-").replaceAll(WHITESPACE, " ").trim().toLowerCase();

const addIssue = (
  ctx: z.RefinementCtx,
  path: readonly (string | number)[],
  message: string,
): void => {
  ctx.addIssue({ code: "custom", path: [...path], message });
};

const hasUniqueValues = (values: readonly unknown[]): boolean =>
  new Set(values).size === values.length;

type PublishedPeriods = SearchPlanBase["periods"]["published"];

const breaksUnfilteredMode = (published: PublishedPeriods): boolean =>
  ["none", "all"].includes(published.mode) &&
  (published.count !== null || published.references.length > 0);

const breaksLatestMode = (published: PublishedPeriods): boolean =>
  published.mode === "latest" && (published.count === null || published.references.length > 0);

const breaksNamedMode = (published: PublishedPeriods): boolean =>
  published.mode === "named" && (published.count !== null || published.references.length === 0);

const validatePublishedMode = (published: PublishedPeriods, ctx: z.RefinementCtx): void => {
  const path = ["periods", "published"];
  if (breaksUnfilteredMode(published))
    addIssue(ctx, path, "This published mode cannot have a count or references.");
  if (breaksLatestMode(published))
    addIssue(ctx, path, "Latest periods require a count and no references.");
  if (breaksNamedMode(published))
    addIssue(ctx, path, "Named periods require references and no count.");
};

const validatePublished = (plan: SearchPlanBase, ctx: z.RefinementCtx): void => {
  const { published } = plan.periods;
  if (!plan.periods.includeCurrent && published.mode === "none")
    addIssue(ctx, ["periods"], "Select at least one period source.");
  validatePublishedMode(published, ctx);
};

const breaksSelfMode = (authors: SearchPlanBase["authors"]): boolean =>
  authors.mode === "self" && (authors.references.length > 0 || !authors.includeSelf);

const validateAuthors = (plan: SearchPlanBase, ctx: z.RefinementCtx): void => {
  const { authors } = plan;
  if (breaksSelfMode(authors))
    addIssue(ctx, ["authors"], "Self mode requires no references and includeSelf.");
  if (authors.mode === "all_visible" && authors.references.length > 0)
    addIssue(ctx, ["authors", "references"], "All-visible mode cannot have references.");
  if (authors.mode === "selected" && authors.references.length === 0)
    addIssue(ctx, ["authors", "references"], "Selected mode requires references.");
};

const validateLinkedSubjects = (plan: SearchPlanBase, ctx: z.RefinementCtx): void => {
  const { subjects } = plan;
  if (subjects.linkedActivityMode !== "exclude" && subjects.productReferences.length === 0)
    addIssue(
      ctx,
      ["subjects", "productReferences"],
      "Linked activity expansion requires a product reference.",
    );
};

const validateUniqueArrays = (plan: SearchPlanBase, ctx: z.RefinementCtx): void => {
  const references = [
    [plan.periods.published.references, ["periods", "published", "references"]],
    [plan.authors.references, ["authors", "references"]],
    [plan.subjects.productReferences, ["subjects", "productReferences"]],
    [plan.subjects.activityReferences, ["subjects", "activityReferences"]],
    [plan.stages.references, ["stages", "references"]],
  ] as const;
  references.forEach(([values, path]) => {
    if (!hasUniqueValues(values.map(normalizeEntityReference)))
      addIssue(ctx, path, "References must be unique after normalization.");
  });
  const arrays = [
    [plan.subjects.parentKinds, ["subjects", "parentKinds"]],
    [plan.recordKinds, ["recordKinds"]],
    [plan.filters.itemTypes, ["filters", "itemTypes"]],
    [plan.filters.itemWorkflowStatuses, ["filters", "itemWorkflowStatuses"]],
    [plan.filters.riskSeverities, ["filters", "riskSeverities"]],
    [plan.filters.decisionStates, ["filters", "decisionStates"]],
    [plan.filters.decisionTiming, ["filters", "decisionTiming"]],
    [plan.filters.canonicalHealth, ["filters", "canonicalHealth"]],
    [plan.filters.priorityRanks, ["filters", "priorityRanks"]],
    [plan.output.groupBy, ["output", "groupBy"]],
  ] as const;
  arrays.forEach(([values, path]) => {
    if (!hasUniqueValues(values)) addIssue(ctx, path, "Values must be unique.");
  });
};

const permitsKind = (kinds: readonly string[], kind: string): boolean =>
  kinds.length === 0 || kinds.includes(kind);

const hasItemFilter = ({ filters }: SearchPlanBase): boolean =>
  filters.itemTypes.length > 0 ||
  filters.itemWorkflowStatuses.length > 0 ||
  filters.carriedOver !== null;

const hasDecisionFilter = ({ filters }: SearchPlanBase): boolean =>
  filters.decisionStates.length > 0 || filters.decisionTiming.length > 0;

const validateRecordKindFilters = (plan: SearchPlanBase, ctx: z.RefinementCtx): void => {
  const requirements = [
    [hasItemFilter(plan), "item", "Item filters require item records."],
    [plan.filters.riskSeverities.length > 0, "risk", "Risk filters require risk records."],
    [hasDecisionFilter(plan), "decision", "Decision filters require decision records."],
  ] as const;
  requirements.forEach(([isFiltered, kind, message]) => {
    if (isFiltered && !permitsKind(plan.recordKinds, kind)) addIssue(ctx, ["recordKinds"], message);
  });
};

const validateHealthAndPriorityFilters = (plan: SearchPlanBase, ctx: z.RefinementCtx): void => {
  const { filters, recordKinds } = plan;
  if (
    filters.canonicalHealth.length > 0 &&
    recordKinds.length > 0 &&
    !recordKinds.some((kind) => statusRecordKinds.has(kind))
  )
    addIssue(ctx, ["recordKinds"], "Canonical health requires a status record kind.");
  if (filters.priorityRanks.length > 0 && filters.hasPriority !== true)
    addIssue(ctx, ["filters", "hasPriority"], "Priority ranks require hasPriority true.");
};

const excludesSemanticKinds = (kinds: SearchPlanBase["recordKinds"]): boolean =>
  !kinds.some((kind) => semanticRecordKinds.has(kind)) && kinds.length > 0;

const validateRetrieval = (plan: SearchPlanBase, ctx: z.RefinementCtx): void => {
  const { retrieval } = plan;
  if (retrieval.mode === "structured" && retrieval.semanticQuery !== null)
    addIssue(
      ctx,
      ["retrieval", "semanticQuery"],
      "Structured retrieval requires a null semantic query.",
    );
  if (
    retrieval.mode === "semantic_ranked" &&
    (retrieval.semanticQuery === null || excludesSemanticKinds(plan.recordKinds))
  )
    addIssue(
      ctx,
      ["retrieval"],
      "Semantic retrieval requires a query and a semantic-capable record kind.",
    );
};

const validateOutput = (plan: SearchPlanBase, ctx: z.RefinementCtx): void => {
  const { output } = plan;
  if (output.mode === "comparison" && output.groupBy.length === 0)
    addIssue(ctx, ["output", "groupBy"], "Comparison requires grouping.");
};

/** Applies cross-field validation rules to a parsed search plan. */
export const validateSearchPlan = (plan: SearchPlanBase, ctx: z.RefinementCtx): void => {
  validatePublished(plan, ctx);
  validateAuthors(plan, ctx);
  validateLinkedSubjects(plan, ctx);
  validateUniqueArrays(plan, ctx);
  validateRecordKindFilters(plan, ctx);
  validateHealthAndPriorityFilters(plan, ctx);
  validateRetrieval(plan, ctx);
  validateOutput(plan, ctx);
};
