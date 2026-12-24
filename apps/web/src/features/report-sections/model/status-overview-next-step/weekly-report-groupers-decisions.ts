import type {
  Escalation,
  ReportSectionReadModel,
  UnbackedMark,
  WeeklyReportReadModel,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { initialsFromName } from "../weekly-report-groupers/weekly-report-groupers";
import type {
  ProductAttention,
  WeeklyReportDecision,
  WeeklyReportPriority,
} from "../weekly-report-groupers/weekly-report-types";

type SectionDecision = ReportSectionReadModel["decisions"][number];
type SectionItem = ReportSectionReadModel["items"][number];

interface ResolvedProduct {
  readonly projectId: string;
  readonly projectName: string;
}

// Decisions are grouped only when their current record carries a product parent.
function resolveDecisionProduct(
  projectNames: ReadonlyMap<string, string>,
  decision: SectionDecision,
  unknownLabel: string,
): ResolvedProduct | undefined {
  if (decision.productId) {
    return {
      projectId: decision.productId,
      projectName: projectNames.get(decision.productId) ?? unknownLabel,
    };
  }
  return undefined;
}

interface DecisionEntry {
  readonly section: ReportSectionReadModel;
  readonly target: ResolvedProduct;
  readonly decision: SectionDecision;
  readonly idx: number;
}

function deriveWeeklyReportDecision({
  section,
  target,
  decision,
  idx,
}: DecisionEntry): WeeklyReportDecision {
  return {
    id: decision.id ?? `decision-${section.reportSectionId}-${idx}`,
    badge: target.projectName,
    owner: initialsFromName(section.authorName),
    text: decision.text,
    comments: decision.comments ?? [],
    canReview: section.canReview ?? false,
  };
}

// Product-parented decisions only; activity-parented decisions render in their
// activity lane and parentless records are rejected as invalid input.
export function groupDecisionsByProject(
  sections: readonly ReportSectionReadModel[],
  projectNames: ReadonlyMap<string, string>,
  locale: AppLocale = "en",
): Map<string, WeeklyReportDecision[]> {
  const unknownLabel = createTranslatorFor(locale, "leadOverview")("sh.unk");
  const entries = sections.flatMap((section) =>
    // Activity-parented decisions skip product fallback (render under activity).
    section.decisions.flatMap((decision, idx) => {
      if (decision.activityId != null) return [];
      const target = resolveDecisionProduct(projectNames, decision, unknownLabel);
      if (!target) return [];
      return [{ section, target, decision, idx }];
    }),
  );

  return new Map(
    [...Map.groupBy(entries, (entry) => entry.target.projectId)].map(([projectId, group]) => [
      projectId,
      group.map((entry) => deriveWeeklyReportDecision(entry)),
    ]),
  );
}

function toPriority(item: SectionItem & { priorityRank: number }): WeeklyReportPriority {
  if (item.id === undefined) {
    throw new Error("Priority item is missing its persisted id");
  }
  return { id: item.id, rank: item.priorityRank, text: item.text };
}

// Priorities from items with priorityRank, grouped by project. Ranks sort
// ascending within each source section and section blocks are preserved, so a
// product shared across sections is not globally re-sorted.
export function groupPrioritiesByProject(
  sections: readonly ReportSectionReadModel[],
): Map<string, WeeklyReportPriority[]> {
  // Rank-sorted per section, then concatenated — dual-owned products keep blocks.
  const entries = sections.flatMap((section) =>
    section.items
      .filter(
        (
          i,
        ): i is SectionItem & {
          projectId: string;
          priorityRank: number;
        } =>
          // Product-parented only; skip activity items (projectId null).
          i.priorityRank != null && i.projectId != null,
      )
      .toSorted((a, b) => a.priorityRank - b.priorityRank),
  );

  return new Map(
    [...Map.groupBy(entries, (item) => item.projectId)].map(([projectId, items]) => [
      projectId,
      items.map(toPriority),
    ]),
  );
}

export function buildProductToAuthorMap(
  sections: readonly ReportSectionReadModel[],
): Map<string, string[]> {
  const entries = sections.flatMap((section) =>
    section.projects.map((project) => ({
      projectId: project.projectId,
      authorId: section.authorId,
    })),
  );

  return new Map(
    [...Map.groupBy(entries, (entry) => entry.projectId)].map(([projectId, group]) => [
      projectId,
      [...new Set(group.map((entry) => entry.authorId))],
    ]),
  );
}

type RecordedEscalation = Exclude<Escalation, { readonly type: "unbacked_mark" }>;

// Highest-severity recorded risk of the product, surfaced as the needsAttention
// banner. Builder order is severity-first only within one section, so rank
// explicitly across sections. A mark without a risk is a note beside the
// status, never an entry of Risks & Blockers.
export function findNeedsAttention(
  api: Pick<WeeklyReportReadModel, "escalations">,
  productId: string,
  authorId?: string,
): ProductAttention {
  const recorded = api.escalations.filter(
    (candidate): candidate is RecordedEscalation =>
      candidate.type !== "unbacked_mark" &&
      candidate.productId === productId &&
      (authorId === undefined || candidate.authorId === authorId),
  );
  const escalation = recorded.find(({ type }) => type === "blocked") ?? recorded[0];
  if (!escalation) return {};
  return {
    needsAttention: escalation.description,
    needsAttentionSeverity: escalation.type === "blocked" ? "blocked" : "at-risk",
  };
}

export function findUnbackedMark(
  api: Pick<WeeklyReportReadModel, "escalations">,
  productId: string,
): { readonly unbackedMark?: UnbackedMark } {
  const signal = api.escalations.find(
    (candidate) => candidate.type === "unbacked_mark" && candidate.productId === productId,
  );
  return signal?.type === "unbacked_mark" ? { unbackedMark: signal.mark } : {};
}
