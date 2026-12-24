import type { ReportSectionReadModel } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../../i18n/config";
import { buildHeadActivityRecords, type WeeklyProductStatus } from "../../../../report-sections";
import type { LeadGroup } from "./weekly-report-page-helpers";

export interface LeadCard {
  readonly group: LeadGroup;
  /** The statuses of the card that need attention, products and directions alike. */
  readonly trouble: readonly WeeklyProductStatus[];
}

const isTrouble = (status: WeeklyProductStatus | null): status is "blocked" | "at-risk" =>
  status === "blocked" || status === "at-risk";

function cardRank({ trouble }: LeadCard): number {
  if (trouble.includes("blocked")) return 0;
  return trouble.length > 0 ? 1 : 2;
}

function leadCard(
  group: LeadGroup,
  sections: readonly ReportSectionReadModel[],
  locale: AppLocale,
): LeadCard {
  const own = sections.filter((section) => section.authorId === group.id);
  const statuses = [
    ...group.products.map(({ status }) => status),
    ...buildHeadActivityRecords(own, locale).map(({ tone }) => tone),
  ];
  return { group, trouble: statuses.filter(isTrouble) };
}

/** Blocked leads first, then at risk, then the rest; one rank keeps its order. */
export function orderLeadCards(
  groups: readonly LeadGroup[],
  sections: readonly ReportSectionReadModel[],
  locale: AppLocale,
): readonly LeadCard[] {
  return groups
    .map((group) => leadCard(group, sections, locale))
    .toSorted((left, right) => cardRank(left) - cardRank(right));
}
