import type { SubmitSectionPayload } from "@weeklyreport/shared";

import { type DraftSaveContent, toActivityStatusPayload } from "./lead-section-draft-payload";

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
export function unfinishedDraftRecords(
  draftPayload: DraftSaveContent,
): readonly UnfinishedDraftRecord[] {
  const risks = draftPayload.risks.flatMap((risk, index) => {
    const missing: string[] = [];
    if (written(risk.impact) === null) missing.push("impact");
    if (written(risk.mitigation) === null) missing.push("mitigation");
    if (missing.length === 0) return [];
    return [
      {
        kind: "risk" as const,
        key: risk.stableId ?? risk.id ?? String(index),
        label: `Finish the risk "${risk.risk}": add its ${missing.join(" and ")}.`,
      },
    ];
  });
  const decisions = draftPayload.decisions.flatMap((decision, index) =>
    written(decision.impact) === null
      ? [
          {
            kind: "decision" as const,
            key: decision.stableId ?? decision.id ?? String(index),
            label: `Finish the decision "${decision.text}": add its impact.`,
          },
        ]
      : [],
  );
  return [...risks, ...decisions];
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
      status: status.status ?? "green",
    })),
    activityStatuses: (draftPayload.activityStatuses ?? []).map((status) =>
      toActivityStatusPayload({ ...status, status: status.status ?? "green" }),
    ),
    stageStatuses: (draftPayload.stageStatuses ?? []).map((status) => ({
      ...status,
      status: status.status ?? "green",
    })),
    confirmed: true,
  };
}
