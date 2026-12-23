import type {
  CanonicalStatus,
  ReportSectionReadModel,
  SectionActivity,
} from "@weeklyreport/shared";
import { trafficLightToCanonical } from "@weeklyreport/shared";

import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import { activityDisplayTitle } from "../../../shared/lib/activity/activity-display";

export type ActivitySectionSlice = Pick<
  ReportSectionReadModel,
  | "reportSectionId"
  | "authorId"
  | "authorName"
  | "activities"
  | "items"
  | "risks"
  | "decisions"
  | "canReview"
>;

export interface HeadActivityRecords {
  readonly key: string;
  readonly reportSectionId: string;
  readonly authorId: string;
  readonly authorName: string;
  readonly canReview: boolean;
  readonly activityName: string;
  readonly tone: CanonicalStatus | null;
  readonly note: string | null;
  readonly linkedProducts: readonly string[];
  readonly currentItems: ReportSectionReadModel["items"];
  readonly nextItems: ReportSectionReadModel["items"];
  readonly risks: ReportSectionReadModel["risks"];
  readonly decisions: ReportSectionReadModel["decisions"];
}

export function activityHasRecords(card: HeadActivityRecords): boolean {
  return (
    card.currentItems.length + card.nextItems.length + card.risks.length + card.decisions.length > 0
  );
}

export function isQuietActivity(card: HeadActivityRecords): boolean {
  const calm = card.tone !== "blocked" && card.tone !== "at-risk";
  const noNote = card.note === null || card.note.trim() === "";
  return calm && noNote && !activityHasRecords(card);
}

// A list of quiet cards only has no events, so it would print as an empty frame.
export function hasActivityEvents(cards: readonly HeadActivityRecords[]): boolean {
  return cards.some((card) => !isQuietActivity(card));
}

const ACTIVITY_SEVERITY_ORDER = ["blocked", "at-risk", "empty", null, "on-track"] as const;

function activitySeverityRank(tone: CanonicalStatus | null): number {
  return ACTIVITY_SEVERITY_ORDER.indexOf(tone);
}

function activityRecords(
  section: ActivitySectionSlice,
  activity: SectionActivity | null,
  t: ReturnType<typeof createTranslatorFor<"headReports">>,
): HeadActivityRecords {
  const knownIds = new Set(section.activities.map((row) => row.activityId));
  const owns = (id: string | null | undefined) =>
    activity ? id === activity.activityId : id != null && !knownIds.has(id);
  const items = section.items.filter((item) => owns(item.activityId));
  return {
    key: `${section.reportSectionId}::${activity?.activityId ?? "unavailable"}`,
    reportSectionId: section.reportSectionId,
    authorId: section.authorId,
    authorName: section.authorName,
    canReview: section.canReview ?? false,
    activityName: activity
      ? activityDisplayTitle(activity)
      : t("activityRecords.detailsUnavailable"),
    tone: activity ? trafficLightToCanonical(activity.derivedStatus ?? activity.status) : null,
    note: activity ? (activity.note ?? null) : t("activityRecords.detailsUnavailableNote"),
    linkedProducts: activity?.linkedProducts.map((product) => product.productName) ?? [],
    currentItems: items.filter((item) => item.type === "current"),
    nextItems: items.filter((item) => item.type === "next"),
    risks: section.risks.filter((risk) => owns(risk.activityId)),
    decisions: section.decisions.filter((decision) => owns(decision.activityId)),
  };
}

export function buildHeadActivityRecords(
  sections: readonly ActivitySectionSlice[],
  locale: AppLocale = "en",
): HeadActivityRecords[] {
  const t = createTranslatorFor(locale, "headReports");
  return sections
    .flatMap((section) => {
      const available = section.activities.map((activity) => activityRecords(section, activity, t));
      const unavailable = activityRecords(section, null, t);
      return unavailable.currentItems.length +
        unavailable.nextItems.length +
        unavailable.risks.length +
        unavailable.decisions.length >
        0
        ? [...available, unavailable]
        : available;
    })
    .toSorted(
      (left, right) =>
        activitySeverityRank(left.tone) - activitySeverityRank(right.tone) ||
        left.activityName.localeCompare(right.activityName, locale) ||
        left.authorName.localeCompare(right.authorName, locale),
    );
}
