import type {
  Escalation,
  ReportSectionReadModel,
  WeeklyReportReadModel,
} from "@weeklyreport/shared";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import { escalationText } from "../../../../shared/lib/format/escalation-text";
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

function deriveWeeklyReportDecision(
  section: ReportSectionReadModel,
  target: ResolvedProduct,
  decision: SectionDecision,
  index: number,
): WeeklyReportDecision {
  return {
    id: decision.id ?? `decision-${section.reportSectionId}-${index}`,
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
      group.map((entry) =>
        deriveWeeklyReportDecision(entry.section, entry.target, entry.decision, entry.idx),
      ),
    ]),
  );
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
      items.map((item) => {
        if (item.id === undefined) {
          throw new Error("Priority item is missing its persisted id");
        }
        return { id: item.id, rank: item.priorityRank, text: item.text };
      }),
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

// Highest-severity escalation targeting the product, surfaced as the
// needsAttention banner. Builder order is severity-first only within one
// section, so rank explicitly across sections.
const ESCALATION_SEVERITY_RANK: Record<Escalation["type"], number> = {
  blocked: 0,
  at_risk: 1,
  unresolved_risk: 2,
};

// The red roll-up exists only for a red product, so its row reads Blocked, as
// the product header does.
export function attentionFrom(
  escalation: Escalation | undefined,
  locale: AppLocale,
): ProductAttention {
  if (!escalation) return {};
  return {
    needsAttention: escalationText(escalation, locale),
    needsAttentionSeverity: escalation.type === "unresolved_risk" ? "at-risk" : "blocked",
  };
}

export function findNeedsAttention(
  api: WeeklyReportReadModel,
  productId: string,
  locale: AppLocale,
): ProductAttention {
  const escalation = api.escalations
    .filter((candidate) => candidate.productId === productId)
    .sort((a, b) => ESCALATION_SEVERITY_RANK[a.type] - ESCALATION_SEVERITY_RANK[b.type])[0];
  return attentionFrom(escalation, locale);
}
