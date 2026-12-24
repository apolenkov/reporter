import type { WeeklyReportReadModel } from "@weeklyreport/shared";

import type {
  WeeklyReportDecision,
  WeeklyReportItem,
  WeeklyReportRisk,
} from "../../../../features/report-sections";
import { workflowToItemStatus } from "../../../../features/report-sections/model/item-status/item-status";
import { initialsFromName } from "../../../../features/report-sections/model/weekly-report-groupers/weekly-report-groupers";
import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";

export type Section = WeeklyReportReadModel["leadSections"][number];

export interface PrintActivityAuthorIdentity {
  readonly authorId: string;
  readonly authorName: string;
}

export type PrintActivityItem = WeeklyReportItem & PrintActivityAuthorIdentity;
export type PrintActivityRisk = WeeklyReportRisk & PrintActivityAuthorIdentity;
export type PrintActivityDecision = WeeklyReportDecision & PrintActivityAuthorIdentity;

function requireId(record: { readonly id?: string | undefined }): string {
  if (record.id) return record.id;
  throw new Error("Activity print record is missing id");
}

function authorIdentity(section: Section) {
  return {
    authorId: section.authorId,
    authorName: section.authorName,
  } as const;
}

export function mapItem(
  section: Section,
  activityName: string,
  item: Section["items"][number],
): PrintActivityItem {
  const initials = initialsFromName(section.authorName);
  return {
    id: requireId(item),
    stageLead: `${activityName} · ${initials}`,
    stage: activityName,
    owner: initials,
    text: item.text,
    status: workflowToItemStatus(item.workflowStatus),
    priorityRank: item.priorityRank ?? null,
    comments: item.comments ?? [],
    canReview: section.canReview ?? false,
    ...authorIdentity(section),
    ...(item.nextStepText ? { nextStepText: item.nextStepText } : {}),
    ...(item.resolution ? { resolution: item.resolution } : {}),
    ...(item.outcomeHistory?.length ? { outcomeHistory: item.outcomeHistory } : {}),
  };
}

export function mapRisk(
  section: Section,
  activityName: string,
  { risk, locale }: { readonly risk: Section["risks"][number]; readonly locale: AppLocale },
): PrintActivityRisk {
  const t = createTranslatorFor(locale, "sitePrint");
  const owner = initialsFromName(section.authorName);
  return {
    id: requireId(risk),
    badge: `${activityName} · ${owner}`,
    stage: activityName,
    owner,
    severity: risk.severity,
    text: t("activity.riskSummary", {
      risk: risk.risk,
      impact: risk.impact,
      mitigation: risk.mitigation,
    }),
    problem: risk.risk,
    impact: risk.impact,
    mitigation: risk.mitigation,
    comments: risk.comments ?? [],
    canReview: section.canReview ?? false,
    ...authorIdentity(section),
  };
}

export function mapDecision(
  section: Section,
  activityName: string,
  { decision, index }: { readonly decision: Section["decisions"][number]; readonly index: number },
): PrintActivityDecision {
  const owner = initialsFromName(section.authorName);
  return {
    id: decision.id ?? `decision-${section.reportSectionId}-${String(index)}`,
    badge: `${activityName} · ${owner}`,
    owner,
    text: decision.text,
    comments: decision.comments ?? [],
    canReview: section.canReview ?? false,
    ...authorIdentity(section),
  };
}
