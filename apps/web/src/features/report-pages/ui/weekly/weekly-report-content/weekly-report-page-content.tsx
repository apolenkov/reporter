import type { PeriodStatus, ReportSectionReadModel } from "@weeklyreport/shared";
import { shortNameFromName } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { type JSX, useEffect, useRef } from "react";

import { useAppLocale, useTranslations } from "../../../../../i18n/provider";
import { ExportPdfButton } from "../../../../pdf-export";
import {
  buildHeadActivityRecords,
  hasActivityEvents,
  reportHasContent,
  type WeeklyProductStatus,
} from "../../../../report-sections";
import type { ReviewMode, ReviewModel } from "../../../../review";
import { ReviewAcknowledgeBar, ReviewVerdictBand } from "../../../../review";
import { SCROLL_INTO_VIEW_DELAY_MS } from "../../product/accordion-tokens";
import { DirectionsCard } from "../../report-page/directions-card";
import { REPORT_CARD_CLASS, ReportProducts } from "../../report-page/product-list-card";
import { countStatuses } from "../../report-page/product-list-model";
import { leadNames } from "../../report-summary/product-summary";
import { orderLeadCards } from "./lead-card-order";
import { isSubmittedSection, type LeadGroup } from "./weekly-report-page-helpers";

function SectionVerdict({
  groupId,
  review,
  reviewModel,
  activitySections,
}: {
  readonly groupId: string;
  readonly review: ReviewModel["context"];
  readonly reviewModel: ReviewModel | undefined;
  readonly activitySections: readonly ReportSectionReadModel[];
}) {
  if (!review || !reviewModel) return null;
  const sections = reviewModel.sections.filter((section) =>
    activitySections.some(
      (row) => row.authorId === groupId && row.reportSectionId === section.reportSectionId,
    ),
  );
  return <ReviewVerdictBand sections={sections} onMutated={review.onMutated} inline />;
}
// A reporter with no product records and no activity events would print as an empty frame.
function leadPrintsEmpty(group: LeadGroup, sections: readonly ReportSectionReadModel[]): boolean {
  if (group.products.some(reportHasContent)) return false;
  const own = sections.filter((section) => section.authorId === group.id);
  return !hasActivityEvents(buildHeadActivityRecords(own));
}
interface ReportLeadBodyProps {
  readonly leadGroups: LeadGroup[];
  readonly focusedProductId: string | undefined;
  readonly scrollTargetProductId: string | undefined;
  readonly focusedLeadId: string | undefined;
  readonly scrollTargetLeadId?: string | undefined;
  readonly overviewNavigationEpochs: ReadonlyMap<string, number>;
  readonly review: ReviewModel["context"];
  readonly reviewModel?: ReviewModel;
  readonly activitySections?: readonly ReportSectionReadModel[];
  readonly defaultOpenContentSections?: boolean | undefined;
  readonly includesDrafts?: boolean | undefined;
}

// The card heading names its lead, so the rows name only the others.
function withoutLead(products: LeadGroup["products"], lead: string): LeadGroup["products"] {
  return products.map((product) => ({
    ...product,
    leads: leadNames(product.leads)
      .filter((name) => name !== lead)
      .join(" · "),
  }));
}

function LeadContent({
  group,
  focused,
  ...props
}: ReportLeadBodyProps & { readonly group: LeadGroup; readonly focused: boolean }) {
  const { review, activitySections = [] } = props;
  const name = shortNameFromName(group.name);
  const sections = activitySections.filter((section) => section.authorId === group.id);
  return (
    <>
      <ReportProducts
        reports={withoutLead(group.products, name)}
        cardLead={name}
        rootPrefix={`report-lead-${group.id}-product-`}
        focusedProductId={focused ? props.focusedProductId : undefined}
        scrollTargetProductId={focused ? props.scrollTargetProductId : undefined}
        openContent={props.defaultOpenContentSections ?? false}
        review={review}
        includesDrafts={props.includesDrafts ?? false}
      />
      <DirectionsCard
        sections={sections}
        includesDrafts={!sections.every(isSubmittedSection)}
        review={review}
        lead={name}
      />
    </>
  );
}

export function ReportLeadBody(props: ReportLeadBodyProps): JSX.Element {
  const { leadGroups, review, reviewModel, activitySections = [] } = props;
  const locale = useAppLocale();
  return (
    <div className="space-y-4">
      {orderLeadCards(leadGroups, activitySections, locale).map(({ group, trouble }) => (
        // Stable anchor so a jump can scroll to and focus this card.
        <LeadSection
          key={group.id}
          groupId={group.id}
          groupName={group.name}
          trouble={trouble}
          focused={props.scrollTargetLeadId === group.id}
          navigationEpoch={props.overviewNavigationEpochs.get(group.id) ?? 0}
          printEmpty={leadPrintsEmpty(group, activitySections)}
          verdict={
            <SectionVerdict
              groupId={group.id}
              review={review}
              reviewModel={reviewModel}
              activitySections={activitySections}
            />
          }
        >
          <LeadContent {...props} group={group} focused={props.focusedLeadId === group.id} />
        </LeadSection>
      ))}
    </div>
  );
}

function TroubleCounts({ trouble }: { readonly trouble: readonly WeeklyProductStatus[] }) {
  const t = useTranslations("headReports");
  if (trouble.length === 0) return null;
  const text = countStatuses(trouble)
    .map(({ status, count }) =>
      t(status === "blocked" ? "page.troubleBlocked" : "page.troubleAtRisk", { count }),
    )
    .join(", ");
  return <span className="text-compact text-[var(--color-muted-foreground)]">{text}</span>;
}
interface LeadSectionHeaderProps {
  readonly name: string;
  readonly trouble: readonly WeeklyProductStatus[];
  readonly verdict: ReactNode;
}

function LeadSectionHeader(props: LeadSectionHeaderProps) {
  return (
    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-2">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-3">
        <h2 className="text-lg font-semibold">{props.name}</h2>
        <TroubleCounts trouble={props.trouble} />
      </div>
      {props.verdict}
    </div>
  );
}

interface LeadSectionProps {
  readonly groupId: string;
  readonly groupName: string;
  readonly trouble: readonly WeeklyProductStatus[];
  readonly focused: boolean;
  readonly navigationEpoch: number | undefined;
  readonly printEmpty: boolean;
  readonly children: ReactNode;
  readonly verdict: ReactNode;
}

function useLeadSectionRef(focused: boolean, groupId: string, navigationEpoch: number | undefined) {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (!focused) return;
    const handle = window.setTimeout(() => {
      const el = ref.current;
      if (!el) return;
      el.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        block: "start",
      });
      if (el instanceof HTMLElement) el.focus({ preventScroll: true });
    }, SCROLL_INTO_VIEW_DELAY_MS);
    return () => {
      window.clearTimeout(handle);
    };
  }, [focused, groupId, navigationEpoch]);
  return ref;
}

function LeadSection(props: LeadSectionProps) {
  const t = useTranslations("headReports");
  const ref = useLeadSectionRef(props.focused, props.groupId, props.navigationEpoch);
  const groupDisplayName = shortNameFromName(props.groupName);
  return (
    <section
      ref={ref}
      id={`report-lead-${props.groupId}`}
      data-feedback-anchor={`report-lead-${props.groupId}`}
      tabIndex={-1}
      aria-label={groupDisplayName}
      data-print-empty={props.printEmpty ? "true" : undefined}
      className={`${REPORT_CARD_CLASS} scroll-mt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2`}
    >
      <LeadSectionHeader name={groupDisplayName} trouble={props.trouble} verdict={props.verdict} />
      {props.printEmpty ? (
        <p className="text-sm text-[var(--color-muted-foreground)]">{t("portfolio.noUpdates")}</p>
      ) : null}
      {props.children}
    </section>
  );
}
export function ToolbarExportControl({
  canExportPdf,
  reportId,
  periodStatus,
}: {
  canExportPdf: boolean;
  reportId: string;
  periodStatus: PeriodStatus;
}): JSX.Element | null {
  if (canExportPdf && periodStatus === "published") {
    return <ExportPdfButton reportId={reportId} periodStatus={periodStatus} />;
  }
  return null;
}
export function AcknowledgeSurface({
  reviewModel,
  reportId,
}: {
  readonly reviewModel: ReviewModel;
  readonly reportId: string;
}): JSX.Element | null {
  if (!reviewModel.context || reviewModel.groups.length === 0) return null;
  return (
    <div data-testid="acknowledge-body" data-print-hide="true">
      <ReviewAcknowledgeBar
        reportId={reportId}
        groups={reviewModel.groups}
        currentUserId={reviewModel.context.currentUserId}
        isHeadOrAdmin={reviewModel.isHeadOrAdmin}
      />
    </div>
  );
}
export function ReviewModeVerdictSurface({
  reportId,
  reviewModel,
  reviewMode,
  onNavigateSection,
}: {
  readonly reportId: string;
  readonly reviewModel: ReviewModel;
  readonly reviewMode: ReviewMode;
  readonly onNavigateSection?: ((reportSectionId: string) => void) | undefined;
}): JSX.Element | null {
  if (reviewMode !== "review" || !reviewModel.context) return null;
  return (
    <ReviewVerdictBand
      key={reportId}
      sections={reviewModel.sections}
      onMutated={reviewModel.context.onMutated}
      onNavigateSection={onNavigateSection}
    />
  );
}
