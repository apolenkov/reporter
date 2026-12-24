import type { RetainedIncompleteRecordsOutput } from "@weeklyreport/shared";
import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
import type { AppTranslator } from "../../../../i18n/provider";
import { stageDisplayList } from "../../../../shared/lib/format/stage/stage-label";
import type { RetainedDraftCopySource } from "../../../../shared/lib/navigation/retained-draft-copy";

export type AvailableDrafts = Extract<RetainedIncompleteRecordsOutput, { status: "available" }>;

type DraftDetailKey = "owner" | "impact" | "mitigation" | "stages";

export interface DraftText {
  readonly key: string;
  readonly kind: "Risk" | "Decision";
  readonly text: string;
  readonly details: readonly (readonly [DraftDetailKey, string])[];
  readonly copySource: RetainedDraftCopySource;
}

const present = (
  pairs: readonly (readonly [DraftDetailKey, string | null | undefined])[],
): DraftText["details"] =>
  pairs.flatMap(([label, value]) => (value ? [[label, value] as const] : []));

function riskDraftText(
  drafts: AvailableDrafts,
  risk: AvailableDrafts["risks"][number],
  locale: AppLocale,
): DraftText {
  return {
    key: `risk-${risk.stableId}`,
    kind: "Risk",
    copySource: {
      reportId: drafts.reportId,
      reportSectionId: drafts.reportSectionId,
      kind: "risk",
      stableId: risk.stableId,
    },
    text: risk.risk,
    details: present([
      ["impact", risk.impact],
      ["mitigation", risk.mitigation],
      ["stages", stageDisplayList(risk.stageNames, locale)],
    ]),
  };
}

function decisionDraftText(
  drafts: AvailableDrafts,
  decision: AvailableDrafts["decisions"][number],
  locale: AppLocale,
): DraftText {
  return {
    key: `decision-${decision.stableId}`,
    kind: "Decision",
    copySource: {
      reportId: drafts.reportId,
      reportSectionId: drafts.reportSectionId,
      kind: "decision",
      stableId: decision.stableId,
    },
    text: decision.text,
    details: present([
      ["owner", decision.owner],
      ["impact", decision.impact],
      ["stages", stageDisplayList(decision.stageNames, locale)],
    ]),
  };
}

export function toDraftTexts(drafts: AvailableDrafts, locale: AppLocale): readonly DraftText[] {
  return [
    ...drafts.risks.map((risk) => riskDraftText(drafts, risk, locale)),
    ...drafts.decisions.map((decision) => decisionDraftText(drafts, decision, locale)),
  ];
}

function retainedDetailLabel(label: DraftDetailKey, t: AppTranslator<"leadPeriod">): string {
  return t(`retainedDrafts.${label}`);
}

function clipboardText(draft: DraftText, t: AppTranslator<"leadPeriod">): string {
  return [
    draft.text,
    ...draft.details.map(([label, value]) => `${retainedDetailLabel(label, t)}: ${value}`),
  ]
    .join("\n")
    .trim();
}

export async function copyDraft(draft: DraftText, t: AppTranslator<"leadPeriod">): Promise<void> {
  try {
    await navigator.clipboard.writeText(clipboardText(draft, t));
    toast.success(
      draft.kind === "Risk" ? t("retainedDrafts.copiedRisk") : t("retainedDrafts.copiedDecision"),
    );
  } catch {
    toast.error(t("retainedDrafts.copyFailed"));
  }
}
