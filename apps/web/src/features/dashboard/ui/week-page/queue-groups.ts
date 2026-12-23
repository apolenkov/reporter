import type { LeadInfo } from "../../model/dashboard";

export type QueueGroupKey = "unchecked" | "checked" | "working";

export interface QueueGroup {
  readonly key: QueueGroupKey;
  readonly leads: readonly LeadInfo[];
}

function groupOf(lead: LeadInfo): QueueGroupKey {
  if (lead.status !== "submitted") return "working";
  return lead.reviewState === "approved" ? "checked" : "unchecked";
}

/** Splits the queue by what is left to do; the order inside a group is the queue's. */
export function queueGroups(leads: readonly LeadInfo[]): readonly QueueGroup[] {
  const keys = ["unchecked", "checked", "working"] as const;
  return keys
    .map((key) => ({ key, leads: leads.filter((lead) => groupOf(lead) === key) }))
    .filter((group) => group.leads.length > 0);
}
