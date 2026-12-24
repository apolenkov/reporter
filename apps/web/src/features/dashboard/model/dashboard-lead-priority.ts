import type { LeadStatus } from "../../report-sections";
import type { LeadPriority, ReviewPresentation } from "./dashboard-lead-presentation";

interface PrioritizedLead {
  readonly priority: LeadPriority;
  readonly name: string;
}

const QUEUE_PRIORITY_ORDER: readonly LeadPriority[] = [
  "action-needed",
  "stale",
  "active",
  "complete",
];

interface QueuePriorityInput {
  readonly reviewState: ReviewPresentation["reviewState"];
  readonly canReview: boolean;
  readonly isStale: boolean;
  readonly status: LeadStatus;
}

export function queuePriority({
  reviewState,
  canReview,
  isStale,
  status,
}: QueuePriorityInput): LeadPriority {
  if (reviewState === "changes-requested" || canReview) return "action-needed";
  if (isStale) return "stale";
  return status === "submitted" ? "complete" : "active";
}

export function compareLeadPriority(left: PrioritizedLead, right: PrioritizedLead): number {
  const priorityDifference =
    QUEUE_PRIORITY_ORDER.indexOf(left.priority) - QUEUE_PRIORITY_ORDER.indexOf(right.priority);
  return priorityDifference || left.name.localeCompare(right.name, "en");
}
