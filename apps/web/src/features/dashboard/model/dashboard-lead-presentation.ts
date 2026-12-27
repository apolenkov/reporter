import type { DbRole, SectionReviewView, UnbackedMark } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import type { LeadStatus } from "../../report-sections";

export type ProductStatus = "on-track" | "at-risk" | "blocked";

export interface TrafficLight {
  readonly status: ProductStatus;
  readonly icon: string;
}

/** A lead's own product marked red or yellow without a risk. */
export interface MarkedProduct {
  readonly id: string;
  readonly name: string;
  readonly mark: UnbackedMark;
}

export interface ReviewPresentation {
  readonly reviewState: "changes-requested" | "approved" | "awaiting" | "none";
  readonly reviewLabel: string;
}

export type LeadPriority = "action-needed" | "stale" | "active" | "complete";

export type LeadSignal = "blocked" | "at-risk" | "on-track" | "no-signal";

export interface LeadInfo extends ReviewPresentation {
  readonly id: string;
  readonly initials: string;
  readonly name: string;
  readonly role: DbRole;
  readonly status: LeadStatus;
  readonly trafficLights: readonly TrafficLight[];
  readonly signal: LeadSignal;
  readonly requestsReopen: boolean;
  readonly deadlinePassed: boolean;
  // Started days past the deadline; at most one of the two is set.
  // missedDays: the section is still unsubmitted;
  // lateDays: the submission arrived after the deadline.
  // Null outside an open period, for a returned section, and until live activity
  // agrees with the section.
  readonly missedDays: number | null;
  readonly lateDays: number | null;
  readonly lastEditAt: Date | null;
  readonly submittedAt: Date | null;
  readonly isStale: boolean;
  readonly isCurrentUser: boolean;
  readonly productCount?: number;
  readonly reportContentCount?: number;
  readonly currentItemCount?: number;
  readonly nextItemCount?: number;
  readonly riskCount?: number;
  readonly decisionCount?: number;
  readonly priorityCount?: number;
  readonly activityCount?: number;
  readonly submittedAtLabel?: string | null;
  // Needed by the per-lead Revoke button.
  readonly reportSectionId?: string;
  readonly version?: number;
  readonly reviews: readonly SectionReviewView[];
  readonly attentionLabel: string;
  readonly markedProducts: readonly MarkedProduct[];
  readonly reminderRuleId: string | null;
  readonly actions: {
    readonly canOpen: boolean;
    readonly canRemind: boolean;
    readonly canReview: boolean;
    readonly canRequestChanges: boolean;
    readonly canRevoke: boolean;
  };
  readonly priority: LeadPriority;
}

export function reviewPresentation(
  reviews: readonly SectionReviewView[],
  locale: AppLocale = "en",
  status?: LeadStatus,
): ReviewPresentation {
  const t = createTranslatorFor(locale, "headDashboard");
  const current = reviews.filter((review) => review.isCurrent);
  if (current.some((review) => review.verdict === "changes_requested")) {
    return {
      reviewState: "changes-requested",
      reviewLabel: t("queue.reviewChangesRequested"),
    };
  }
  if (current.some((review) => review.verdict === "approved")) {
    return { reviewState: "approved", reviewLabel: t("queue.reviewApproved") };
  }
  if (status === "submitted" && reviews.some((review) => review.verdict === "changes_requested")) {
    return { reviewState: "awaiting", reviewLabel: t("queue.reviewCorrected") };
  }
  return reviews.length > 0
    ? { reviewState: "awaiting", reviewLabel: t("queue.reviewAwaiting") }
    : { reviewState: "none", reviewLabel: t("queue.reviewNone") };
}

export function attentionLabel(
  trafficLights: readonly TrafficLight[],
  locale: AppLocale = "en",
  markedCount = 0,
): string {
  const tc = createTranslatorFor(locale, "common");
  const status = worstStatusLabel(trafficLights, locale);
  return markedCount > 0
    ? `${status} · ${tc("statuses.markedCount", { count: markedCount })}`
    : status;
}

export function leadSignal(trafficLights: readonly TrafficLight[]): LeadSignal {
  if (trafficLights.some((light) => light.status === "blocked")) return "blocked";
  if (trafficLights.some((light) => light.status === "at-risk")) return "at-risk";
  if (trafficLights.some((light) => light.status === "on-track")) return "on-track";
  return "no-signal";
}

function worstStatusLabel(trafficLights: readonly TrafficLight[], locale: AppLocale): string {
  const tc = createTranslatorFor(locale, "common");
  const signal = leadSignal(trafficLights);
  if (signal === "blocked") return tc("statuses.blocked");
  if (signal === "at-risk") return tc("statuses.atRisk");
  if (signal === "on-track") return tc("statuses.onTrack");
  return createTranslatorFor(locale, "headDashboard")("queue.attentionNoSignal");
}
