import type { Escalation, UnbackedMark, WeeklyReportReadModel } from "@weeklyreport/shared";
import { shortNameFromName } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { stageDisplayName } from "../../../shared/lib/format/stage/stage-label";

// Presentation row for one escalation. Product and author identities remain
// available for grouping and rendering even when display names collide.
export interface BlockedAtRiskItem {
  readonly reportId?: string;
  readonly riskId?: string | undefined;
  readonly productId: string;
  readonly authorId: string;
  readonly severity: "blocked" | "at-risk";
  // Whether the list this row belongs to was built with draft sections.
  readonly includesDrafts: boolean;
  // The product's own mark that no risk explains; a note, not a severity.
  readonly unbackedMark?: UnbackedMark;
  readonly product: string;
  readonly stage: string;
  readonly assignee: string;
  readonly description: string;
}

type RecordedIssue = Exclude<Escalation, { readonly type: "unbacked_mark" }>;

function riskKey(
  issue: Pick<RecordedIssue, "authorId" | "productId" | "type" | "stageName" | "description">,
) {
  return JSON.stringify([
    issue.authorId,
    issue.productId,
    issue.type,
    issue.stageName,
    issue.description,
  ]);
}

// The escalation projection preserves source order within each severity but
// omits the id. Consume equal occurrences in that order, before sorting the rows.
export function riskTargets(
  sections: WeeklyReportReadModel["leadSections"],
): (issue: RecordedIssue) => string | undefined {
  const byIssue = new Map<string, string[]>();
  for (const section of sections) {
    section.risks.forEach((risk) => {
      if (!risk.projectId || !risk.id) return;
      const key = riskKey({
        authorId: section.authorId,
        productId: risk.projectId,
        type: risk.severity === "blocked" ? "blocked" : "unresolved_risk",
        stageName: risk.stageNames.join(", "),
        description: risk.risk,
      });
      const ids = byIssue.get(key) ?? [];
      ids.push(risk.id);
      byIssue.set(key, ids);
    });
  }
  return (issue: RecordedIssue) => byIssue.get(riskKey(issue))?.shift();
}

export function escalationToBlockedItem(
  escalation: Exclude<Escalation, { readonly type: "unbacked_mark" }>,
  locale: AppLocale = "en",
): Omit<BlockedAtRiskItem, "includesDrafts"> {
  return {
    productId: escalation.productId,
    authorId: escalation.authorId,
    // unresolved_risk surfaces as at-risk in the dashboard.
    severity: escalation.type === "blocked" ? "blocked" : "at-risk",
    product: escalation.productName,
    stage: stageDisplayName(escalation.stageName, locale),
    assignee: shortNameFromName(escalation.leadName),
    description: escalation.description,
  };
}

/** Assigns distinct occurrence keys without merging identical risk rows. */
export function keyIssues(
  items: readonly BlockedAtRiskItem[],
): readonly { readonly key: string; readonly item: BlockedAtRiskItem }[] {
  const occurrences = new Map<string, number>();
  return items.map((item) => {
    const contentKey = `${item.productId}|${item.authorId}|${item.stage}|${item.severity}|${item.description}`;
    const occurrence = occurrences.get(contentKey) ?? 0;
    occurrences.set(contentKey, occurrence + 1);
    return { key: `${contentKey}|${occurrence}`, item };
  });
}
