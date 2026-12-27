import type { SubmitSectionPayload } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { type DraftSaveContent, toActivityStatusPayload } from "./lead-section-draft-payload";

export const DEFAULT_SUBMIT_STATUS = "green";

export type LeadSubmitPayload = Omit<SubmitSectionPayload, "activityStatuses" | "stageStatuses"> & {
  readonly activityStatuses: NonNullable<SubmitSectionPayload["activityStatuses"]>;
  readonly stageStatuses: NonNullable<SubmitSectionPayload["stageStatuses"]>;
};

// A detail as the draft carries it: text once written, otherwise missing.
const written = (detail: unknown): string | null => (typeof detail === "string" ? detail : null);

/** A saved risk or decision that still misses a detail a submission needs. */
export interface UnfinishedDraftRecord {
  readonly kind: "risk" | "decision";
  readonly key: string;
  readonly label: string;
}

/**
 * The unfinished risks and decisions a draft carries. They are saved for the
 * author but cannot be submitted, so each one blocks the submission by name.
 */
function riskUnfinishedLabel(
  risk: string,
  { missingImpact, missingMitigation }: { missingImpact: boolean; missingMitigation: boolean },
  t: ReturnType<typeof createTranslatorFor<"leadHeader">>,
): string {
  if (missingImpact && missingMitigation) {
    return t("readiness.finishRiskImpactAndMitigation", { risk });
  }
  if (missingMitigation) return t("readiness.finishRiskMitigation", { risk });
  return t("readiness.finishRiskImpact", { risk });
}

function unfinishedRisks(
  draftRisks: DraftSaveContent["risks"],
  t: ReturnType<typeof createTranslatorFor<"leadHeader">>,
) {
  return draftRisks.flatMap((risk, index) => {
    const missingImpact = written(risk.impact) === null;
    const missingMitigation = written(risk.mitigation) === null;
    if (!missingImpact && !missingMitigation) return [];
    const label = riskUnfinishedLabel(risk.risk, { missingImpact, missingMitigation }, t);
    return [
      {
        kind: "risk" as const,
        key: risk.stableId ?? risk.id ?? String(index),
        label,
      },
    ];
  });
}

export function unfinishedDraftRecords(
  draftPayload: DraftSaveContent,
  locale: AppLocale = "en",
): readonly UnfinishedDraftRecord[] {
  const t = createTranslatorFor(locale, "leadHeader");
  const risks = unfinishedRisks(draftPayload.risks, t);
  const decisions = draftPayload.decisions.flatMap((decision, index) =>
    written(decision.impact) === null
      ? [
          {
            kind: "decision" as const,
            key: decision.stableId ?? decision.id ?? String(index),
            label: t("readiness.finishDecisionImpact", { decision: decision.text }),
          },
        ]
      : [],
  );
  return [...risks, ...decisions];
}

// The status follows the risks: an old mark of a product without one is dropped.
function submittedStageStatuses({ risks, stageStatuses = [] }: DraftSaveContent) {
  const riskyProjects = new Set(risks.map((risk) => risk.projectId));
  return stageStatuses.map((status) => ({
    ...status,
    status: (riskyProjects.has(status.projectId) ? status.status : null) ?? DEFAULT_SUBMIT_STATUS,
  }));
}

/**
 * The submission built from a draft. Only finished risks and decisions travel:
 * callers refuse to submit while `unfinishedDraftRecords` is not empty, so
 * nothing the author saved is dropped by a submission.
 */
export function buildLeadSubmitPayload(
  draftPayload: DraftSaveContent,
  version: number,
): LeadSubmitPayload {
  return {
    ...draftPayload,
    version,
    risks: draftPayload.risks.flatMap((risk) => {
      const impact = written(risk.impact);
      const mitigation = written(risk.mitigation);
      return impact === null || mitigation === null ? [] : [{ ...risk, impact, mitigation }];
    }),
    decisions: draftPayload.decisions.flatMap((decision) => {
      const impact = written(decision.impact);
      return impact === null ? [] : [{ ...decision, impact }];
    }),
    projectStatuses: draftPayload.projectStatuses.map((status) => ({
      projectId: status.projectId,
      status: status.status ?? DEFAULT_SUBMIT_STATUS,
    })),
    activityStatuses: (draftPayload.activityStatuses ?? []).map((status) =>
      toActivityStatusPayload({ ...status, status: status.status ?? DEFAULT_SUBMIT_STATUS }),
    ),
    stageStatuses: submittedStageStatuses(draftPayload),
    confirmed: true,
  };
}
