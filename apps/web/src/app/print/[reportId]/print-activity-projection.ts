import type { ReportSectionReadModel, WeeklyReportReadModel } from "@weeklyreport/shared";
import { activityStatusIn, aggregateTrafficLight } from "@weeklyreport/shared";

import type { WeeklyProductStatus } from "../../../features/report-sections";
import {
  initialsFromName,
  trafficToProductStatus,
} from "../../../features/report-sections/model/weekly-report-groupers/weekly-report-groupers";
import type { AppLocale } from "../../../i18n/config";
import { createTranslatorFor } from "../../../i18n/translate";
import { activityDisplayTitle } from "../../../shared/lib/activity/activity-display";
import {
  mapDecision,
  mapItem,
  mapRisk,
  type PrintActivityAuthorIdentity,
  type PrintActivityDecision,
  type PrintActivityItem,
  type PrintActivityRisk,
  type Section,
} from "./print-report-sections/print-activity-records";

type ActivityStatus = ReportSectionReadModel["activities"][number]["status"];

interface PrintActivityContributor {
  readonly id: string;
  readonly name: string;
  readonly initials: string;
}

/** Frozen title/description pair contributed by one report section author. */
interface PrintActivityPresentation extends PrintActivityAuthorIdentity {
  readonly reportSectionId: string;
  readonly title: string;
  readonly note: string | null;
}

export interface PrintActivityReport {
  readonly id: string;
  readonly name: string;
  readonly status: WeeklyProductStatus;
  readonly contributors: readonly PrintActivityContributor[];
  readonly presentations: readonly PrintActivityPresentation[];
  readonly currentWeek: readonly PrintActivityItem[];
  readonly nextWeek: readonly PrintActivityItem[];
  readonly risks: readonly PrintActivityRisk[];
  readonly decisions: readonly PrintActivityDecision[];
}

interface ActivityAccumulator {
  readonly id: string;
  readonly status: ActivityStatus;
  readonly contributors: readonly PrintActivityContributor[];
  readonly contributorIds: ReadonlySet<string>;
  readonly presentations: readonly PrintActivityPresentation[];
  readonly currentWeek: readonly PrintActivityItem[];
  readonly nextWeek: readonly PrintActivityItem[];
  readonly risks: readonly PrintActivityRisk[];
  readonly decisions: readonly PrintActivityDecision[];
}

function addContributor(accumulator: ActivityAccumulator, section: Section): ActivityAccumulator {
  if (accumulator.contributorIds.has(section.authorId)) return accumulator;
  return {
    ...accumulator,
    contributors: [
      ...accumulator.contributors,
      {
        id: section.authorId,
        name: section.authorName,
        initials: initialsFromName(section.authorName),
      },
    ],
    contributorIds: new Set([...accumulator.contributorIds, section.authorId]),
  };
}

function createAccumulator(id: string): ActivityAccumulator {
  return {
    id,
    status: null,
    contributors: [],
    contributorIds: new Set(),
    presentations: [],
    currentWeek: [],
    nextWeek: [],
    risks: [],
    decisions: [],
  };
}

function addPresentation(
  accumulator: ActivityAccumulator,
  section: Section,
  { activityId, fallbackActivityName }: ActivityNaming,
): ActivityAccumulator {
  if (
    accumulator.presentations.some(
      (presentation) => presentation.reportSectionId === section.reportSectionId,
    )
  ) {
    return accumulator;
  }
  const activity = section.activities.find((candidate) => candidate.activityId === activityId);
  return {
    ...accumulator,
    presentations: [
      ...accumulator.presentations,
      {
        reportSectionId: section.reportSectionId,
        authorId: section.authorId,
        authorName: section.authorName,
        title: activity ? activityDisplayTitle(activity) : fallbackActivityName,
        note: activity?.note ?? null,
      },
    ],
  };
}

interface ActivityNaming {
  readonly activityId: string;
  readonly fallbackActivityName: string;
}

interface SectionScope {
  readonly section: Section;
  readonly locale: AppLocale;
  readonly title: (activityId: string) => string;
  readonly update: (
    activityId: string,
    apply: (current: ActivityAccumulator) => ActivityAccumulator,
  ) => void;
}

function createSectionScope(
  result: Map<string, ActivityAccumulator>,
  section: Section,
  locale: AppLocale,
): SectionScope {
  const fallbackActivityName = createTranslatorFor(locale, "sitePrint")("activity.fallbackName");
  const activityById = new Map(
    section.activities.map((activity) => [activity.activityId, activity]),
  );
  return {
    section,
    locale,
    title: (activityId) => {
      const activity = activityById.get(activityId);
      return activity ? activityDisplayTitle(activity) : fallbackActivityName;
    },
    update: (activityId, apply) => {
      const current = result.get(activityId) ?? createAccumulator(activityId);
      const presented = addPresentation(current, section, { activityId, fallbackActivityName });
      result.set(activityId, addContributor(apply(presented), section));
    },
  };
}

function accumulateStatuses({ section, update }: SectionScope): void {
  section.activities.forEach((activity) => {
    update(activity.activityId, (current) => ({
      ...current,
      status: aggregateTrafficLight([current.status, activityStatusIn(activity)]),
    }));
  });
}

function accumulateItems({ section, title, update }: SectionScope): void {
  section.items.forEach((item) => {
    const activityId = item.activityId;
    if (activityId == null) return;
    update(activityId, (current) => {
      const field = item.type === "current" ? "currentWeek" : "nextWeek";
      return {
        ...current,
        [field]: [...current[field], mapItem(section, title(activityId), item)],
      };
    });
  });
}

function accumulateRisks({ section, locale, title, update }: SectionScope): void {
  section.risks.forEach((risk) => {
    const activityId = risk.activityId;
    if (activityId == null) return;
    update(activityId, (current) => ({
      ...current,
      risks: [...current.risks, mapRisk(section, title(activityId), { risk, locale })],
    }));
  });
}

function accumulateDecisions({ section, title, update }: SectionScope): void {
  section.decisions.forEach((decision, index) => {
    const activityId = decision.activityId;
    if (activityId == null) return;
    update(activityId, (current) => ({
      ...current,
      decisions: [
        ...current.decisions,
        mapDecision(section, title(activityId), { decision, index }),
      ],
    }));
  });
}

function accumulateSection(
  activities: ReadonlyMap<string, ActivityAccumulator>,
  section: Section,
  locale: AppLocale,
): ReadonlyMap<string, ActivityAccumulator> {
  const result = new Map(activities);
  const scope = createSectionScope(result, section, locale);
  accumulateStatuses(scope);
  accumulateItems(scope);
  accumulateRisks(scope);
  accumulateDecisions(scope);
  return result;
}

export function buildPrintActivityReports(
  sections: WeeklyReportReadModel["leadSections"],
  locale: AppLocale = "en",
): readonly PrintActivityReport[] {
  const fallbackActivityName = createTranslatorFor(locale, "sitePrint")("activity.fallbackName");
  const accumulated = sections.reduce<ReadonlyMap<string, ActivityAccumulator>>(
    (activities, section) => accumulateSection(activities, section, locale),
    new Map(),
  );
  return [...accumulated.values()].map((activity) => {
    const titles = [...new Set(activity.presentations.map((presentation) => presentation.title))];
    return {
      id: activity.id,
      name: titles.length === 1 ? (titles[0] ?? fallbackActivityName) : fallbackActivityName,
      status: trafficToProductStatus(activity.status),
      contributors: activity.contributors,
      presentations: activity.presentations,
      currentWeek: activity.currentWeek,
      nextWeek: activity.nextWeek,
      risks: activity.risks,
      decisions: activity.decisions,
    };
  });
}
