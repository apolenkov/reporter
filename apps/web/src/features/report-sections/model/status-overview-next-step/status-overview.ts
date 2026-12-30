import type {
  CanonicalStatus,
  ItemOutcomeEvent,
  ItemResolution,
  LeadStatusOverviewOutput,
  RecordCommentView,
  ReportSectionReadModel,
  RiskSeverity,
  UnbackedMark,
} from "@weeklyreport/shared";
import { MS_PER_WEEK } from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { formatPeriodRange } from "../../../../shared/lib/format/format-date";
import type { WeekRecordChange } from "../week-changes/week-record-changes";
import {
  buildStatusOverviewUnit,
  collectOrderedStatusOverviewUnitIds,
} from "./status-overview-projector";
import type { PriorVerdictState } from "./status-overview-verdict";

export type StatusOverviewSection = Pick<
  ReportSectionReadModel,
  "projects" | "referencedProjects" | "activities" | "items" | "risks" | "statusesFrozen"
> &
  Partial<Pick<ReportSectionReadModel, "decisions">>;

interface StatusOverviewPeriodLabels {
  readonly previouslyPlanned: string | null;
  readonly currentWeek: string;
  readonly nextWeek: string;
}

type StatusOverviewPreviousPlan =
  | {
      readonly availability: "available";
      readonly source: "published" | "submitted";
      readonly section: StatusOverviewSection;
    }
  | {
      readonly availability: "unavailable";
      readonly reason: string;
    };

export interface StatusOverviewProjectionSource {
  readonly currentSection: StatusOverviewSection;
  readonly previousPlan: StatusOverviewPreviousPlan;
  readonly periods: StatusOverviewPeriodLabels;
  readonly currentItemsEditable: boolean;
  readonly locale?: AppLocale | undefined;
}

export type StatusOverviewUnitKind = "product" | "activity";

export interface StatusOverviewEditTarget {
  readonly focusNextStep?: boolean | undefined;
  readonly recordId: string;
  readonly source: "current" | "next";
}

export interface StatusOverviewCreateTarget {
  readonly source: "current" | "next";
  readonly unitKind: "product" | "activity";
  readonly unitId: string;
  readonly stageName?: string | undefined;
}

/** A risk or decision started from one reporting unit of the Overview. */
export interface StatusOverviewRecordTarget {
  readonly severity?: "at-risk" | "blocked";
  readonly kind: "risk" | "decision";
  readonly unitKind: "product" | "activity";
  readonly unitId: string;
}

export interface StatusOverviewItem {
  readonly key: string;
  readonly recordId: string | null;
  readonly source: "previous" | "current" | "next";
  readonly editTarget: StatusOverviewEditTarget | null;
  readonly stableId: string | null;
  readonly text: string;
  readonly tag: string;
  readonly stageNames: readonly string[];
  readonly priorityRank?: number | null | undefined;
  readonly pausedReason: string | null;
  readonly nextStepText?: string | null;
  readonly statusRiskText?: string | null;
  /** Server-owned cancellation metadata. */
  readonly resolution: ItemResolution | null;
  /** Server-owned append-only outcome audit. */
  readonly outcomeHistory: readonly ItemOutcomeEvent[];
  /** Scoped review comments on this record. */
  readonly comments: readonly RecordCommentView[];
  readonly canResolve: boolean;
  readonly canRestore: boolean;
  readonly workflowStatus: ReportSectionReadModel["items"][number]["workflowStatus"];
  /** True only for the live Current occurrence awaiting explicit lead confirmation. */
  readonly needsConfirmation?: boolean;
  readonly continuity: "continued" | "unplanned" | null;
  /** Previous items only: pending (rail) or the accepted verdict (stamp). */
  readonly verdict?: PriorVerdictState;
  /** Current items only: plain-language summary of changes since the predecessor. */
  readonly weekChanges?: readonly WeekRecordChange[];
}

type StatusOverviewColumn =
  | {
      readonly availability: "available";
      readonly items: readonly StatusOverviewItem[];
    }
  | {
      readonly availability: "unavailable";
      readonly reason: string;
      readonly items: readonly [];
    };

export interface StatusOverviewStage {
  readonly name: string;
  readonly status: CanonicalStatus;
}

export interface StatusOverviewUnit {
  /** No stages configured on this object, not just none assigned to this author. */
  readonly unstaged?: boolean;
  readonly key: string;
  readonly id: string;
  readonly kind: StatusOverviewUnitKind;
  readonly name: string;
  readonly historical: boolean;
  readonly status: CanonicalStatus;
  /** Products only: an own mark that no complete risk explains. */
  readonly unbackedMark?: UnbackedMark | null;
  readonly stages: readonly StatusOverviewStage[];
  readonly linkedProducts: readonly string[];
  readonly records?: readonly {
    recordId?: string | undefined;
    authorName?: string | undefined;
    unfinishedLabel?: string | undefined;
    key: string;
    kind: "risk" | "decision";
    /** The risk's own code; icon and color are picked from it, never from the translated label. */
    severity?: RiskSeverity | undefined;
    text: string;
    stableId?: string | null | undefined;
    details: readonly (readonly [string, string | null])[];
  }[];
  /** Weekly title/description overrides; also used by stage-free projects. */
  readonly activityFields?:
    | {
        readonly titleOverride: string | null;
        readonly description: string | null;
        /** Catalogue identity shown beside the weekly override. */
        readonly catalogueName: string;
      }
    | undefined;
  readonly columns: {
    readonly lastWeek: StatusOverviewColumn;
    readonly priorCommitments: StatusOverviewColumn;
    readonly currentWeek: StatusOverviewColumn;
    readonly nextWeek: StatusOverviewColumn;
  };
}

export interface StatusOverviewModel {
  readonly periods: StatusOverviewPeriodLabels;
  readonly previousPlanSource: "published" | "submitted" | null;
  readonly previousPlanNotice?: string;
  readonly units: readonly StatusOverviewUnit[];
  readonly sourceCounts: {
    readonly previouslyPlanned: number;
    readonly currentWeek: number;
    readonly nextWeek: number;
  };
}

export interface StatusOverviewProjectionOptions {
  readonly currentSection?: ReportSectionReadModel | undefined;
  readonly currentItemsEditable?: boolean | undefined;
  readonly locale?: AppLocale | undefined;
}

const PREVIOUS_PLAN_UNAVAILABLE_KEY: Readonly<
  Record<
    Extract<LeadStatusOverviewOutput["predecessor"], { availability: "unavailable" }>["reason"],
    "ov.pn" | "ov.ps" | "ov.pi"
  >
> = {
  no_predecessor: "ov.pn",
  section_unavailable: "ov.ps",
  invalid_published_snapshot: "ov.pi",
};

function shiftPeriod(date: Date): Date {
  return new Date(date.getTime() + MS_PER_WEEK);
}

// A frozen presentation shows the authorized source discussion, never what a
// dirty editor still holds; the editor itself is left untouched.
function withSourceComments(
  draft: ReportSectionReadModel,
  source: StatusOverviewSection,
): ReportSectionReadModel {
  const sourceComments = new Map(
    source.items.map((item) => [item.stableId ?? item.id, item.comments]),
  );
  return {
    ...draft,
    items: draft.items.map((item) => ({
      ...item,
      comments: sourceComments.get(item.stableId ?? item.id) ?? [],
    })),
  };
}

function overviewCurrentSection(
  output: LeadStatusOverviewOutput,
  options: StatusOverviewProjectionOptions | undefined,
): StatusOverviewSection {
  const draft = options?.currentSection;
  if (!draft) return output.current.section;
  if (options.currentItemsEditable === true) return draft;
  return withSourceComments(draft, output.current.section);
}

/** Where the last plan came from, or the refusal to show it, in the lead's language. */
function previousPlanField(
  predecessor: LeadStatusOverviewOutput["predecessor"],
  t: ReturnType<typeof createTranslatorFor>,
): StatusOverviewProjectionSource["previousPlan"] {
  if (predecessor.availability !== "available")
    return {
      availability: "unavailable",
      reason: t(PREVIOUS_PLAN_UNAVAILABLE_KEY[predecessor.reason]),
    };
  return { availability: "available", source: predecessor.source, section: predecessor.section };
}

/** The three period labels the column heads show. */
function periodFields(
  output: LeadStatusOverviewOutput,
  locale: AppLocale,
): StatusOverviewProjectionSource["periods"] {
  return {
    previouslyPlanned:
      "periodStart" in output.predecessor
        ? formatPeriodRange(output.predecessor.periodStart, output.predecessor.periodEnd, locale)
        : null,
    currentWeek: formatPeriodRange(output.current.periodStart, output.current.periodEnd, locale),
    nextWeek: formatPeriodRange(
      shiftPeriod(output.current.periodStart),
      shiftPeriod(output.current.periodEnd),
      locale,
    ),
  };
}

function normalizeOverviewInput(
  output: LeadStatusOverviewOutput,
  options: StatusOverviewProjectionOptions | undefined,
  locale: AppLocale,
): StatusOverviewProjectionSource {
  const t = createTranslatorFor(locale, "leadOverview");
  return {
    currentSection: overviewCurrentSection(output, options),
    currentItemsEditable: options?.currentItemsEditable === true,
    locale,
    previousPlan: previousPlanField(output.predecessor, t),
    periods: periodFields(output, locale),
  };
}

// The rendered columns are the counting authority: a source count is the
// number of item rows the lead actually sees in that temporal lane, so
// intentionally visible resolved history is counted too.
function sumColumnCounts(
  units: readonly StatusOverviewUnit[],
): StatusOverviewModel["sourceCounts"] {
  return units.reduce(
    (counts, unit) => ({
      previouslyPlanned: counts.previouslyPlanned + unit.columns.priorCommitments.items.length,
      currentWeek: counts.currentWeek + unit.columns.currentWeek.items.length,
      nextWeek: counts.nextWeek + unit.columns.nextWeek.items.length,
    }),
    { previouslyPlanned: 0, currentWeek: 0, nextWeek: 0 },
  );
}

/** Projects the validated wire response into the route-independent Overview UI model. */
export function projectStatusOverview(
  output: LeadStatusOverviewOutput,
  options?: StatusOverviewProjectionOptions,
): StatusOverviewModel {
  const input = normalizeOverviewInput(output, options, options?.locale ?? "en");
  const previousSection =
    input.previousPlan.availability === "available" ? input.previousPlan.section : null;
  const units = (["product", "activity"] as const).flatMap((kind) =>
    collectOrderedStatusOverviewUnitIds(input.currentSection, previousSection, kind).map((id) =>
      buildStatusOverviewUnit(kind, id, { input, previous: previousSection }),
    ),
  );
  return {
    periods: input.periods,
    previousPlanSource:
      input.previousPlan.availability === "available" ? input.previousPlan.source : null,
    ...(input.previousPlan.availability === "unavailable"
      ? { previousPlanNotice: input.previousPlan.reason }
      : {}),
    units,
    sourceCounts: sumColumnCounts(units),
  };
}
