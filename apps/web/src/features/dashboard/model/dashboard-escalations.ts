import type { Escalation, UnbackedMark } from "@weeklyreport/shared";
import { shortNameFromName } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { stageDisplayName } from "../../../shared/lib/format/stage-label";

// Presentation row for one escalation. Product and author identities remain
// available for grouping and rendering even when display names collide.
export interface BlockedAtRiskItem {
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

export interface ProductGroup {
  readonly productId: string;
  readonly product: string;
  readonly items: readonly BlockedAtRiskItem[];
}

export function groupByProduct(items: readonly BlockedAtRiskItem[]): readonly ProductGroup[] {
  return [...Map.groupBy(items, (item) => item.productId)].flatMap(([productId, group]) => {
    const first = group[0];
    return first ? [{ productId, product: first.product, items: group }] : [];
  });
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
