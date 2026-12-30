import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type {
  WeeklyProductReport,
  WeeklyReportDecision,
  WeeklyReportItem,
  WeeklyReportRisk,
} from "../../../report-sections";
import { sortByPriorityRank } from "../../../report-sections";
import { type AccordionReviewContext, ReviewedRow } from "../../../review";
import { SectionHeader } from "./accordion-row-primitives";
import { DecisionRow, EscalationRow, ItemRow, RiskRow } from "./accordion-rows";
import { SECTION_DIVIDER } from "./accordion-tokens";

function ItemsSection({
  title,
  items,
  review,
}: {
  readonly title: string;
  readonly items: readonly WeeklyReportItem[];
  readonly review: AccordionReviewContext | undefined;
}) {
  const t = useTranslations("headReports");
  return (
    <div className={SECTION_DIVIDER}>
      <SectionHeader title={title} count={t("accordion.itemCount", { count: items.length })} />
      <div className="space-y-px">
        {items.map((item, index) => (
          <ReviewedRow
            key={item.id}
            review={review}
            anchor={{ itemId: item.id }}
            record={item}
            subject={item.text}
          >
            <ItemRow item={item} index={index} />
          </ReviewedRow>
        ))}
      </div>
    </div>
  );
}

function RiskRows({
  risks,
  review,
}: {
  readonly risks: readonly WeeklyReportRisk[];
  readonly review: AccordionReviewContext | undefined;
}) {
  return (
    <>
      {risks.map((risk) => (
        <ReviewedRow
          key={risk.id}
          review={review}
          anchor={{ riskId: risk.id }}
          record={risk}
          subject={risk.problem}
        >
          <RiskRow risk={risk} />
        </ReviewedRow>
      ))}
    </>
  );
}

interface RisksSectionProps {
  readonly risks: readonly WeeklyReportRisk[];
  readonly needsAttention: string | undefined;
  readonly needsAttentionSeverity: "blocked" | "at-risk" | undefined;
  readonly showNeedsAttention: boolean;
  readonly review: AccordionReviewContext | undefined;
}

function RisksSection({
  risks,
  needsAttention,
  needsAttentionSeverity,
  showNeedsAttention,
  review,
}: RisksSectionProps) {
  const t = useTranslations("headReports");
  return (
    <div className={SECTION_DIVIDER}>
      <SectionHeader
        title={t("accordion.risksAndBlockers")}
        count={`${risks.length + (showNeedsAttention ? 1 : 0)}`}
      />
      <div className="space-y-1">
        {showNeedsAttention && needsAttention ? (
          <EscalationRow
            description={needsAttention}
            severity={needsAttentionSeverity ?? "at-risk"}
          />
        ) : null}
        <RiskRows risks={risks} review={review} />
      </div>
    </div>
  );
}

function DecisionsSection({
  decisions,
  review,
}: {
  readonly decisions: readonly WeeklyReportDecision[];
  readonly review: AccordionReviewContext | undefined;
}) {
  const t = useTranslations("headReports");
  return (
    <div className={SECTION_DIVIDER}>
      <SectionHeader title={t("accordion.decisions")} count={`${decisions.length}`} />
      <div className="space-y-px">
        {decisions.map((decision) => (
          <ReviewedRow
            key={decision.id}
            review={review}
            anchor={{ decisionId: decision.id }}
            record={decision}
            subject={decision.text}
          >
            <DecisionRow decision={decision} />
          </ReviewedRow>
        ))}
      </div>
    </div>
  );
}

function EmptyReportNote() {
  const t = useTranslations("headReports");
  return (
    <p data-print-hide="true" className="text-sm text-[var(--color-muted-foreground)]">
      {t("portfolio.noUpdates")}
    </p>
  );
}

function WeekSections({
  report,
  review,
}: {
  readonly report: WeeklyProductReport;
  readonly review: AccordionReviewContext | undefined;
}) {
  const t = useTranslations("headReports");
  return (
    <>
      {report.currentWeek.length > 0 && (
        <ItemsSection
          title={t("accordion.currentWeek")}
          items={sortByPriorityRank(report.currentWeek)}
          review={review}
        />
      )}
      {report.nextWeek.length > 0 && (
        <ItemsSection
          title={t("accordion.nextWeek")}
          items={sortByPriorityRank(report.nextWeek)}
          review={review}
        />
      )}
    </>
  );
}

function hasNoRecords(report: WeeklyProductReport): boolean {
  return [report.currentWeek, report.nextWeek, report.risks, report.decisions].every(
    (records) => records.length === 0,
  );
}

interface AccordionSectionsProps {
  readonly report: WeeklyProductReport;
  readonly review: AccordionReviewContext | undefined;
  readonly showNeedsAttention: boolean;
}

export function AccordionSections({
  report,
  review,
  showNeedsAttention,
}: AccordionSectionsProps): JSX.Element {
  const isEmpty = !showNeedsAttention && hasNoRecords(report);
  return (
    <div className="space-y-5 border-t border-[var(--color-border-subtle)] px-5 pb-5 pt-4">
      {report.weeklyNote ? <p>{report.weeklyNote}</p> : isEmpty && <EmptyReportNote />}
      <WeekSections report={report} review={review} />
      {(report.risks.length > 0 || showNeedsAttention) && (
        <RisksSection
          risks={report.risks}
          needsAttention={report.needsAttention}
          needsAttentionSeverity={report.needsAttentionSeverity}
          showNeedsAttention={showNeedsAttention}
          review={review}
        />
      )}
      {report.decisions.length > 0 && (
        <DecisionsSection decisions={report.decisions} review={review} />
      )}
    </div>
  );
}
