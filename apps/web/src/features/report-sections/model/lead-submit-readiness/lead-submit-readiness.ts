import {
  type ReportSectionReadModel,
  submitSectionSchema,
  validateSubmitInput,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { AutosaveState } from "../autosave/autosave-types";
import { isUnconfirmedCarried } from "../lead-actions/lead-item-actions";
import type { DraftSaveContent } from "../lead-form-2/lead-section-draft-payload";
import { buildLeadSubmitPayload, unfinishedDraftRecords } from "../lead-form-2/lead-submit-payload";
import type { Product, RiskEntry } from "../status-overview-next-step/types";
import { computeCoupling, validateCoupling } from "../status-risk/coupling";
import {
  activityPromotions,
  type LeadSubmitStatusIdentity,
  projectPromotions,
  stagePromotions,
  submitSchemaIssueLabel,
  validationIssueLabel,
} from "./report-content";

interface LeadSubmitBlockingIssue {
  readonly id: string;
  readonly label: string;
  readonly overviewFocus?: string | undefined;
}

export interface LeadSubmitReadinessInput {
  readonly draftSection: ReportSectionReadModel | null;
  readonly draftPayload: DraftSaveContent | null;
  readonly products: readonly Product[];
  readonly activities: readonly { id: string; name: string }[];
  readonly stages: readonly {
    projectId: string;
    stageId: string;
    // null = unresolved stage label; rendered as "Unnamed stage", never the raw id.
    name: string | null;
  }[];
  readonly ownRisks: readonly RiskEntry[];
  readonly autosaveState: AutosaveState;
  readonly submitPending: boolean;
}

export interface LeadSubmitReadiness {
  readonly unsetStatuses: readonly LeadSubmitStatusIdentity[];
  readonly willAutoPromote: readonly LeadSubmitStatusIdentity[];
  readonly blockingIssues: readonly LeadSubmitBlockingIssue[];
  /** Carried continuations the lead has not confirmed; each one blocks submit. */
  readonly pendingReviewCount: number;
  readonly autosaveState: AutosaveState;
  readonly submitPending: boolean;
  readonly canOpenConfirmation: boolean;
}

/** Counter text shared by the readiness copy and the sticky Save/Submit cluster. */
export function pendingReviewLabel(count: number, locale: AppLocale = "en"): string {
  return createTranslatorFor(locale, "leadHeader")("readiness.pendingReview", { count });
}

export function committedRisks(risks: readonly RiskEntry[]): readonly RiskEntry[] {
  return risks.filter((risk) => risk.text.trim().length > 0 && risk.mitigation.trim().length > 0);
}

function couplingIssues(
  products: readonly Product[],
  ownRisks: readonly RiskEntry[],
  locale: AppLocale,
): LeadSubmitBlockingIssue[] {
  const t = createTranslatorFor(locale, "leadHeader");
  const coupling = computeCoupling(products, committedRisks(ownRisks));
  const missingIds = new Set(validateCoupling(coupling).missing);
  return coupling
    .filter((entry) => missingIds.has(entry.productId))
    .map((entry) => ({
      id: `risk-stage:${entry.productId}`,
      label: t("readiness.riskStageIssue", { productName: entry.productName }),
      overviewFocus: `product:${entry.productId}`,
    }));
}

// Unfinished risks and decisions are saved but cannot be submitted.
function unfinishedRecordIssues(
  draftPayload: DraftSaveContent,
  locale: AppLocale,
): LeadSubmitBlockingIssue[] {
  return unfinishedDraftRecords(draftPayload, locale).map((record) => ({
    id: `unfinished-${record.kind}:${record.key}`,
    label: record.label,
    overviewFocus: `finish-${record.kind}:${record.key}`,
  }));
}

const MISSING_CURRENT_ITEM = "MISSING_CURRENT_ITEM" as const;

function unitTarget(row?: {
  activityId?: string | null | undefined;
  projectId?: string | null | undefined;
  productId?: string | null | undefined;
}) {
  if (row?.activityId) return `activity:${row.activityId}`;
  const id = row?.projectId ?? row?.productId;
  return id ? `product:${id}` : undefined;
}

function schemaTarget(draft: DraftSaveContent, path: readonly PropertyKey[]): string | undefined {
  const [group, index] = path;
  if (typeof index !== "number") return undefined;
  if (group === "projectStatuses" || group === "activityStatuses" || group === "stageStatuses")
    return unitTarget(draft[group]?.[index]);
  if (group === "items") return itemTarget(draft.items[index]);
  return recordTarget(draft, path, index);
}

function itemTarget(item?: DraftSaveContent["items"][number]) {
  if (!item) return undefined;
  const identity = item.stableId ?? item.id;
  return identity ? `edit:${item.type}:${identity}` : unitTarget(item);
}

function recordTarget(draft: DraftSaveContent, path: readonly PropertyKey[], index: number) {
  const [group, , field] = path;
  if (group !== "risks" && group !== "decisions") return undefined;
  const record = draft[group][index];
  const id = record?.stableId ?? record?.id;
  if (!id) return unitTarget(record);
  const kind = group === "risks" ? "risk" : "decision";
  const name = field === "risk" ? "text" : String(field);
  return `finish-${kind}:${id}/${name}`;
}

/** Schema rejections of the payload, each pointing at its row when the row is known. */
function submitSchemaIssues(
  draftPayload: DraftSaveContent,
  issues: readonly (ValidationIssue & { readonly path: readonly PropertyKey[] })[],
  locale: AppLocale,
): LeadSubmitBlockingIssue[] {
  const t = createTranslatorFor(locale, "leadHeader");
  return issues.map((issue, index) => {
    const overviewFocus = schemaTarget(draftPayload, issue.path);
    return {
      id: `submit-schema:${issue.path.join(".")}:${issue.code}:${index}`,
      label: submitSchemaIssueLabel(issue, t),
      ...(overviewFocus ? { overviewFocus } : {}),
    };
  });
}

interface ValidationIssue {
  readonly code: string;
  readonly message: string;
}

type LeadHeaderTranslator = ReturnType<typeof createTranslatorFor<"leadHeader">>;

interface ValidationRowsContext {
  readonly issues: readonly ValidationIssue[];
  readonly t: LeadHeaderTranslator;
  readonly draftSection: ReportSectionReadModel;
  readonly draftPayload: DraftSaveContent;
  readonly missingStatuses: readonly string[];
  readonly missingCurrentProjectIds: readonly string[];
}

// Same order as validateSubmitInput, independent of translated or duplicate names.
function missingStatuses(section: ReportSectionReadModel, draft: DraftSaveContent) {
  const products = section.projects.filter(
    (p) => !draft.projectStatuses.some((s) => s.projectId === p.projectId),
  );
  const activities = section.activities.filter(
    (a) => !draft.activityStatuses?.some((s) => s.activityId === a.activityId),
  );
  const stages = section.projects.flatMap((p) =>
    p.ownedStages
      .filter(
        (stage) =>
          !draft.stageStatuses?.some(
            (s) => s.projectId === p.projectId && s.stageId === stage.stageId,
          ),
      )
      .map(() => p),
  );
  return [...products, ...activities, ...stages].map((row) => unitTarget(row) ?? "report-write");
}

/** Projects the submitted payload leaves without a current item. */
function currentlessProjectIds(
  draftSection: ReportSectionReadModel,
  submitData: Pick<ReturnType<typeof submitSectionSchema.parse>, "items">,
): string[] {
  return draftSection.projects
    .filter(
      (project) =>
        !submitData.items.some(
          (item) => item.projectId === project.projectId && item.type === "current",
        ),
    )
    .map((project) => project.projectId);
}

/** Every carried item that lacks its confirmation becomes a row of its own. */
function unconfirmedCarriedRows(
  items: DraftSaveContent["items"],
  t: LeadHeaderTranslator,
): LeadSubmitBlockingIssue[] {
  return items.filter(isUnconfirmedCarried).map((item, itemIndex) => {
    const identity = item.stableId ?? item.id;
    return {
      id: `submit-validation:UNCONFIRMED_CARRIED_ITEM:${identity ?? String(itemIndex)}`,
      label: t("readiness.reviewItem", { text: item.text }),
      overviewFocus: identity ? `confirm:current:${identity}` : unitTarget(item),
    };
  });
}

/** One validation row: its label, plus the add focus for a missing current item. */
function validationIssueRow(
  issue: ValidationIssue,
  index: number,
  context: ValidationRowsContext,
): LeadSubmitBlockingIssue {
  const earlierMissing = context.issues
    .slice(0, index)
    .filter((candidate) => candidate.code === issue.code).length;
  const missingCurrentProjectId =
    issue.code === MISSING_CURRENT_ITEM
      ? context.missingCurrentProjectIds[earlierMissing]
      : undefined;
  const statusFocus =
    issue.code === "MISSING_TRAFFIC_LIGHT" ? context.missingStatuses[earlierMissing] : undefined;
  const project = context.draftSection.projects.find(
    (candidate) => candidate.projectId === missingCurrentProjectId,
  );
  return {
    id: `submit-validation:${issue.code}:${index}`,
    label: validationIssueLabel(issue, project?.projectName, context.t),
    overviewFocus: missingCurrentProjectId ? `add:product:${missingCurrentProjectId}` : statusFocus,
  };
}

/** One row per validation issue; unconfirmed carried items become one row each. */
function validationIssueRows(context: ValidationRowsContext): LeadSubmitBlockingIssue[] {
  return context.issues.flatMap((issue, index) =>
    issue.code === "UNCONFIRMED_CARRIED_ITEM"
      ? unconfirmedCarriedRows(context.draftPayload.items, context.t)
      : [validationIssueRow(issue, index, context)],
  );
}

function submissionIssues(
  input: LeadSubmitReadinessInput,
  locale: AppLocale,
): LeadSubmitBlockingIssue[] {
  const { draftSection, draftPayload } = input;
  if (!draftSection || !draftPayload) return [];

  const unfinished = unfinishedRecordIssues(draftPayload, locale);
  if (unfinished.length > 0) return unfinished;
  const submitInput = submitSectionSchema.safeParse(
    buildLeadSubmitPayload(draftPayload, draftSection.version),
  );
  if (!submitInput.success) {
    return submitSchemaIssues(draftPayload, submitInput.error.issues, locale);
  }
  return validationIssueRows({
    issues: validateSubmitInput(draftSection, submitInput.data),
    t: createTranslatorFor(locale, "leadHeader"),
    draftSection,
    draftPayload,
    missingStatuses: missingStatuses(draftSection, draftPayload),
    missingCurrentProjectIds: currentlessProjectIds(draftSection, submitInput.data),
  });
}

function statusLabelMaps(input: LeadSubmitReadinessInput) {
  return {
    products: new Map(input.products.map((item) => [item.id, item.name])),
    activities: new Map(input.activities.map((item) => [item.id, item.name])),
    stages: new Map(input.stages.map((item) => [`${item.projectId}:${item.stageId}`, item.name])),
  };
}

export function deriveLeadSubmitReadiness(
  input: LeadSubmitReadinessInput,
  locale: AppLocale = "en",
): LeadSubmitReadiness {
  const t = createTranslatorFor(locale, "leadHeader");
  const labels = statusLabelMaps(input);
  const willAutoPromote = [
    ...projectPromotions(input.draftPayload, labels.products, locale),
    ...activityPromotions(input.draftPayload, labels.activities, locale),
    ...stagePromotions(input.draftPayload, labels, locale),
  ];
  const blockingIssues = [
    ...(input.draftPayload ? [] : [{ id: "missing-draft", label: t("readiness.missingDraft") }]),
    ...submissionIssues(input, locale),
    ...couplingIssues(input.products, input.ownRisks, locale),
  ];
  return {
    unsetStatuses: willAutoPromote,
    willAutoPromote,
    blockingIssues,
    pendingReviewCount: (input.draftPayload?.items ?? []).filter(isUnconfirmedCarried).length,
    autosaveState: input.autosaveState,
    submitPending: input.submitPending,
    canOpenConfirmation: blockingIssues.length === 0 && !input.submitPending,
  };
}
