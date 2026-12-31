import { hasVisibleText } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import type { Messages } from "../../../../i18n/messages";
import { createTranslatorFor } from "../../../../i18n/translate";
import { stageDisplayName } from "../../../../shared/lib/format/stage/stage-label";
import type { DraftSaveContent } from "../lead-form-2/lead-section-draft-payload";

// Structural minimum for the content check: both the mapper's
// `WeeklyProductReport` and the presentation `ProductReport` satisfy it.
export interface ReportContentSummary {
  readonly weeklyNote?: string;
  readonly unbackedMark?: "red" | "yellow";
  readonly needsAttention?: string | undefined;
  readonly currentWeek: readonly unknown[];
  readonly nextWeek: readonly unknown[];
  readonly risks: readonly unknown[];
  readonly decisions: readonly unknown[];
  readonly priorities: readonly unknown[];
}

// Single source for accordion visibility, focused-product selection, and
// per-lead grouping so those views cannot diverge on what "has content" means.
export function reportHasContent(report: ReportContentSummary): boolean {
  return (
    Boolean(report.weeklyNote && hasVisibleText(report.weeklyNote)) ||
    report.unbackedMark !== undefined ||
    (report.needsAttention?.trim().length ?? 0) > 0 ||
    report.currentWeek.length > 0 ||
    report.nextWeek.length > 0 ||
    report.risks.length > 0 ||
    report.decisions.length > 0 ||
    report.priorities.length > 0
  );
}

type LeadHeaderTranslator = ReturnType<typeof createTranslatorFor<"leadHeader">>;
type ReadinessKey = `readiness.${keyof Messages["leadHeader"]["readiness"]}`;
const ISSUE_FALLBACK: ReadinessKey = "readiness.issueFallback";

const SCHEMA_MESSAGE_KEYS: Readonly<Record<string, ReadinessKey>> = {
  "Only unfinished current work may have a next-period commitment.":
    "readiness.schemaNextPlanUnfinished",
  "A paused item requires a non-blank reason.": "readiness.schemaPausedReasonRequired",
  "Only paused items may carry a pause reason.": "readiness.schemaPausedReasonOnly",
  "A record must have exactly one parent — a product or an activity.":
    "readiness.schemaParentRequired",
  "A product-parented record requires at least one stage.": "readiness.schemaProductStageRequired",
  "An activity-parented record must not carry a stage.": "readiness.schemaActivityNoStage",
  "A record can be deleted only once per save.": "readiness.schemaDeleteOnce",
  "A record cannot be both saved and deleted.": "readiness.schemaSaveAndDelete",
  "Text must not contain null bytes": "readiness.schemaNullBytes",
  "Stage must not contain null bytes": "readiness.schemaNullBytes",
  "Text must contain visible characters": "readiness.schemaVisibleText",
  "Stage must contain visible characters": "readiness.schemaVisibleText",
  "Blank text resets the Activity description.": "readiness.schemaBlankActivity",
  "Describe the next-period commitment explicitly.": "readiness.schemaOutcomeCommitment",
  "A won't-do outcome requires a reason.": "readiness.schemaWontDoReasonRequired",
  "Only a won't-do outcome may carry a reason.": "readiness.schemaWontDoReasonOnly",
  "Only a continue outcome may carry a next step.": "readiness.schemaContinueNextOnly",
};

const UNNAMED_PRODUCT = "readiness.unnamedProduct";

function trafficLightIssueLabel(message: string, t: LeadHeaderTranslator): string {
  const project = /^Project (.+) must have a traffic light status\.$/u.exec(message);
  if (project?.[1] !== undefined)
    return t("readiness.projectNeedsTrafficLight", { name: project[1] });
  const activity = /^Activity (.+) must have a traffic light status\.$/u.exec(message);
  if (activity?.[1] !== undefined) {
    return t("readiness.activityNeedsTrafficLight", { name: activity[1] });
  }
  const stage = /^Stage (.+) of project (.+) must have a traffic light status\.$/u.exec(message);
  if (stage?.[1] !== undefined && stage[2] !== undefined) {
    return t("readiness.stageNeedsTrafficLight", { stage: stage[1], project: stage[2] });
  }
  return t(ISSUE_FALLBACK);
}

function schemaIssueLabel(
  issue: { readonly code: string; readonly message: string },
  t: LeadHeaderTranslator,
): string {
  if (issue.code === "too_big") return t("readiness.schemaTooLong");
  if (issue.code === "too_small") return t("readiness.schemaTooShort");
  if (issue.code === "invalid_type") return t("readiness.schemaRequired");
  const known = SCHEMA_MESSAGE_KEYS[issue.message];
  return known === undefined ? t(ISSUE_FALLBACK) : t(known);
}

export function validationIssueLabel(
  issue: { readonly code: string; readonly message: string },
  projectName: string | undefined,
  t: LeadHeaderTranslator,
): string {
  if (issue.code === "MISSING_CURRENT_ITEM") {
    return t("readiness.projectNeedsCurrentItem", {
      name: projectName ?? t(UNNAMED_PRODUCT),
    });
  }
  if (issue.code === "MISSING_TRAFFIC_LIGHT") return trafficLightIssueLabel(issue.message, t);
  if (issue.code === "SECTION_ALREADY_SUBMITTED") return t("readiness.alreadySubmitted");
  return t(ISSUE_FALLBACK);
}

export function submitSchemaIssueLabel(
  issue: { readonly code: string; readonly message: string },
  t: LeadHeaderTranslator,
): string {
  return schemaIssueLabel(issue, t);
}

// ---------------------------------------------------------------------------
// Auto-promotion rows: the product/activity/stage statuses a submit will set
// from names alone, labelled in the lead's language.
// ---------------------------------------------------------------------------

export interface LeadSubmitStatusIdentity {
  readonly id: string;
  readonly kind: "product" | "activity" | "stage";
  readonly label: string;
}

/** Name lookups the promotion labels are built from. */
export interface StatusPromotionLabels {
  readonly products: ReadonlyMap<string, string>;
  readonly stages: ReadonlyMap<string, string | null>;
}

export function projectPromotions(
  draftPayload: DraftSaveContent | null,
  labels: ReadonlyMap<string, string>,
  locale: AppLocale,
): LeadSubmitStatusIdentity[] {
  const t: LeadHeaderTranslator = createTranslatorFor(locale, "leadHeader");
  return (draftPayload?.projectStatuses ?? []).flatMap((status) =>
    status.status == null
      ? [
          {
            id: `product:${status.projectId}`,
            kind: "product" as const,
            label: labels.get(status.projectId) ?? t(UNNAMED_PRODUCT),
          },
        ]
      : [],
  );
}

export function activityPromotions(
  draftPayload: DraftSaveContent | null,
  labels: ReadonlyMap<string, string>,
  locale: AppLocale,
): LeadSubmitStatusIdentity[] {
  const t: LeadHeaderTranslator = createTranslatorFor(locale, "leadHeader");
  return (draftPayload?.activityStatuses ?? []).flatMap((status) =>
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

export function stagePromotions(
  draftPayload: DraftSaveContent | null,
  labels: StatusPromotionLabels,
  locale: AppLocale,
): LeadSubmitStatusIdentity[] {
  const t: LeadHeaderTranslator = createTranslatorFor(locale, "leadHeader");
  return (draftPayload?.stageStatuses ?? []).flatMap((status) => {
    if (status.status != null) return [];
    const product = labels.products.get(status.projectId) ?? t(UNNAMED_PRODUCT);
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
