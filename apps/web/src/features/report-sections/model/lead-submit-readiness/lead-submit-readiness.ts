import {
  type ReportSectionReadModel,
  submitSectionSchema,
  validateSubmitInput,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { stageDisplayName } from "../../../../shared/lib/format/stage-label";
import type { AutosaveState } from "../autosave/autosave-types";
import { isUnconfirmedCarried } from "../lead-actions/lead-item-actions";
import type { DraftSaveContent } from "../lead-form-2/lead-section-draft-payload";
import {
  buildLeadSubmitPayload,
  type UnfinishedDraftRecord,
  unfinishedDraftRecords,
} from "../lead-form-2/lead-submit-payload";
import type { Product, RiskEntry } from "../status-overview-next-step/types";
import { computeCoupling, validateCoupling } from "../status-risk/coupling";
import { submitSchemaIssueLabel, validationIssueLabel } from "./report-content";

interface LeadSubmitStatusIdentity {
  readonly id: string;
  readonly kind: "product" | "activity" | "stage";
  readonly label: string;
}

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

type DraftRisk = DraftSaveContent["risks"][number];
type DraftDecision = DraftSaveContent["decisions"][number];

function findDraftRisk(draftPayload: DraftSaveContent, key: string): DraftRisk | undefined {
  return draftPayload.risks.find(
    (candidate, index) => (candidate.stableId ?? candidate.id ?? String(index)) === key,
  );
}

function findDraftDecision(draftPayload: DraftSaveContent, key: string): DraftDecision | undefined {
  return draftPayload.decisions.find(
    (candidate, index) => (candidate.stableId ?? candidate.id ?? String(index)) === key,
  );
}

function riskUnfinishedLabel(risk: DraftRisk, locale: AppLocale): string {
  const t = createTranslatorFor(locale, "leadHeader");
  const missingImpact = typeof risk.impact !== "string";
  const missingMitigation = typeof risk.mitigation !== "string";
  if (missingImpact && missingMitigation) {
    return t("readiness.finishRiskImpactAndMitigation", { risk: risk.risk });
  }
  if (missingMitigation) return t("readiness.finishRiskMitigation", { risk: risk.risk });
  return t("readiness.finishRiskImpact", { risk: risk.risk });
}

function unfinishedRecordLabel(
  record: UnfinishedDraftRecord,
  draftPayload: DraftSaveContent,
  locale: AppLocale,
): string {
  if (record.kind === "risk") {
    const risk = findDraftRisk(draftPayload, record.key);
    return risk === undefined ? record.label : riskUnfinishedLabel(risk, locale);
  }
  const decision = findDraftDecision(draftPayload, record.key);
  return decision === undefined
    ? record.label
    : createTranslatorFor(locale, "leadHeader")("readiness.finishDecisionImpact", {
        decision: decision.text,
      });
}

// Unfinished risks and decisions are saved but cannot be submitted.
function unfinishedRecordIssues(
  draftPayload: DraftSaveContent,
  locale: AppLocale,
): LeadSubmitBlockingIssue[] {
  return unfinishedDraftRecords(draftPayload, locale).map((record) => ({
    id: `unfinished-${record.kind}:${record.key}`,
    label: unfinishedRecordLabel(record, draftPayload, locale),
    overviewFocus: `finish-${record.kind}:${record.key}`,
  }));
}

const MISSING_CURRENT_ITEM = "MISSING_CURRENT_ITEM" as const;

function submissionIssues(
  input: LeadSubmitReadinessInput,
  locale: AppLocale,
): LeadSubmitBlockingIssue[] {
  const draftPayload = input.draftPayload;
  if (!input.draftSection || !draftPayload) return [];

  const unfinished = unfinishedRecordIssues(draftPayload, locale);
  if (unfinished.length > 0) return unfinished;

  const submitInput = submitSectionSchema.safeParse(
    buildLeadSubmitPayload(draftPayload, input.draftSection.version),
  );
  if (!submitInput.success) {
    const t = createTranslatorFor(locale, "leadHeader");
    return submitInput.error.issues.map((issue, index) => {
      const itemIndex = issue.path[0] === "items" ? issue.path[1] : undefined;
      const item = typeof itemIndex === "number" ? draftPayload.items[itemIndex] : undefined;
      const identity = item?.stableId ?? item?.id;
      return {
        id: `submit-schema:${issue.path.join(".")}:${issue.code}:${index}`,
        label: submitSchemaIssueLabel(issue, t),
        ...(item && identity ? { overviewFocus: `edit:${item.type}:${identity}` } : {}),
      };
    });
  }

  const validationIssues = validateSubmitInput(input.draftSection, submitInput.data);
  const missingCurrentProjectIds = input.draftSection.projects
    .filter(
      (project) =>
        !submitInput.data.items.some(
          (item) => item.projectId === project.projectId && item.type === "current",
        ),
    )
    .map((project) => project.projectId);
  const t = createTranslatorFor(locale, "leadHeader");
  return validationIssues.flatMap((issue, index) => {
    if (issue.code !== "UNCONFIRMED_CARRIED_ITEM") {
      const missingCurrentIndex = validationIssues
        .slice(0, index)
        .filter((candidate) => candidate.code === "MISSING_CURRENT_ITEM").length;
      const missingCurrentProjectId =
        issue.code === MISSING_CURRENT_ITEM
          ? missingCurrentProjectIds[missingCurrentIndex]
          : undefined;
      const project = input.draftSection?.projects.find(
        (candidate) => candidate.projectId === missingCurrentProjectId,
      );
      return [
        {
          id: `submit-validation:${issue.code}:${index}`,
          label: validationIssueLabel(issue, project?.projectName, t),
          ...(missingCurrentProjectId
            ? {
                overviewFocus: `add:product:${missingCurrentProjectId}`,
              }
            : {}),
        },
      ];
    }
    return draftPayload.items.filter(isUnconfirmedCarried).map((item, itemIndex) => {
      const identity = item.stableId ?? item.id;
      return {
        id: `submit-validation:${issue.code}:${identity ?? String(itemIndex)}`,
        label: t("readiness.reviewItem", { text: item.text }),
        ...(identity ? { overviewFocus: `confirm:current:${identity}` } : {}),
      };
    });
  });
}

function statusLabelMaps(input: LeadSubmitReadinessInput) {
  return {
    products: new Map(input.products.map((item) => [item.id, item.name])),
    activities: new Map(input.activities.map((item) => [item.id, item.name])),
    stages: new Map(input.stages.map((item) => [`${item.projectId}:${item.stageId}`, item.name])),
  };
}
function projectPromotions(
  input: LeadSubmitReadinessInput,
  labels: ReadonlyMap<string, string>,
  locale: AppLocale,
): LeadSubmitStatusIdentity[] {
  const t = createTranslatorFor(locale, "leadHeader");
  return (input.draftPayload?.projectStatuses ?? []).flatMap((status) =>
    status.status == null
      ? [
          {
            id: `product:${status.projectId}`,
            kind: "product" as const,
            label: labels.get(status.projectId) ?? t("readiness.unnamedProduct"),
          },
        ]
      : [],
  );
}

function activityPromotions(
  input: LeadSubmitReadinessInput,
  labels: ReadonlyMap<string, string>,
  locale: AppLocale,
): LeadSubmitStatusIdentity[] {
  const t = createTranslatorFor(locale, "leadHeader");
  return (input.draftPayload?.activityStatuses ?? []).flatMap((status) =>
    status.status == null
      ? [
          {
            id: `activity:${status.activityId}`,
            kind: "activity" as const,
            label: labels.get(status.activityId) ?? t("readiness.unnamedActivity"),
          },
        ]
      : [],
  );
}

function stagePromotions(
  input: LeadSubmitReadinessInput,
  labels: Pick<ReturnType<typeof statusLabelMaps>, "products" | "stages">,
  locale: AppLocale,
): LeadSubmitStatusIdentity[] {
  const t = createTranslatorFor(locale, "leadHeader");
  return (input.draftPayload?.stageStatuses ?? []).flatMap((status) => {
    if (status.status != null) return [];
    const product = labels.products.get(status.projectId) ?? t("readiness.unnamedProduct");
    const rawStage = labels.stages.get(`${status.projectId}:${status.stageId}`);
    const stage =
      rawStage == null ? t("readiness.unnamedStage") : stageDisplayName(rawStage, locale);
    return [
      {
        id: `stage:${status.projectId}:${status.stageId}`,
        kind: "stage" as const,
        label: `${product} / ${stage}`,
      },
    ];
  });
}

export function deriveLeadSubmitReadiness(
  input: LeadSubmitReadinessInput,
  locale: AppLocale = "en",
): LeadSubmitReadiness {
  const t = createTranslatorFor(locale, "leadHeader");
  const labels = statusLabelMaps(input);
  const willAutoPromote = [
    ...projectPromotions(input, labels.products, locale),
    ...activityPromotions(input, labels.activities, locale),
    ...stagePromotions(input, labels, locale),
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
