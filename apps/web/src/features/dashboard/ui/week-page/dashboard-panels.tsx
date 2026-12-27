import type { WeeklyReportReadModel } from "@weeklyreport/shared";
import Link from "next/link";
import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { figureScopeSentence } from "../../../../shared/lib/format/figure-scope";
import { toIsoDateString } from "../../../../shared/lib/format/format-date";
import type { DashboardQueueFilter } from "../../../../shared/lib/navigation/dashboard-view-state";
import { REPORTS_TRENDS_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import type { MappedReviewDashboard, MappedWeeklyDashboard } from "../../model/dashboard";
import { AlertBar } from "../alert-bar";
import { usePendingQueueFocus } from "../dashboard-parts/queue-heading-chrome";
import {
  DashboardActivityIssue,
  DashboardReviewIssue,
  DashboardSourceSlot,
  type DashboardSourceState,
} from "../dashboard-source-slot/dashboard-source-slot";
import { KpiCards } from "../dashboard-source-slot/kpi-cards";
import { LeadSummaryTable } from "../dashboard-source-slot/lead-summary-table";
import { DashboardHotBlock } from "./dashboard-hot-block";
import { ReopenKpiTile } from "./reopen-kpi-tile";

export interface DashboardPanelsProps {
  readonly activitySource: DashboardSourceState;
  readonly queue?: MappedReviewDashboard | undefined;
  readonly queueSource: DashboardSourceState;
  readonly reviewReady: boolean;
  readonly reviewSource: DashboardSourceState;
  readonly weeklySource: DashboardSourceState;
  readonly weekly?: MappedWeeklyDashboard | undefined;
  readonly weeklyReport?: WeeklyReportReadModel | undefined;
  readonly reminderRuleId: string | null;
  readonly onRefreshDashboard: () => void;
  readonly queueFilter?: DashboardQueueFilter | null | undefined;
  readonly queueHref?: string | undefined;
  readonly risksExpanded?: boolean | undefined;
  readonly risksHref?: string | undefined;
  readonly onRisksExpandedChange?: ((expanded: boolean) => void) | undefined;
  readonly onRisksActivate?: (() => void) | undefined;
  readonly groupScopeVisible?: boolean | undefined;
  readonly queueLoaded?: boolean | undefined;
  readonly now?: Date | undefined;
}

function useQueueFocus(props: DashboardPanelsProps) {
  const ready = props.queue !== undefined && props.queueLoaded !== false;
  const sources = [props.queueSource, props.reviewSource, props.activitySource];
  const failed = !ready && sources.some((source) => source.isError || source.stalled);
  return usePendingQueueFocus(
    props.queueFilter === "pending",
    failed ? undefined : props.weeklyReport?.reportId,
    ready,
  );
}

function DashboardKpiPanel(props: DashboardPanelsProps) {
  const t = useTranslations("headDashboard");
  const requestQueueFocus = useQueueFocus(props);
  return (
    <DashboardSourceSlot
      kind="kpi"
      ready={props.weekly !== undefined}
      source={props.weeklySource}
      title={t("panels.kpi")}
    >
      {props.weekly ? (
        <KpiCards
          data={props.weekly.kpi}
          items={props.weekly.blockedAtRisk}
          returns={<ReopenKpiTile />}
          queueHref={props.queueHref}
          onQueueActivate={requestQueueFocus}
          risksHref={props.risksHref}
          queueFiltered={props.queueFilter === "pending"}
          risksExpanded={props.risksExpanded ?? false}
          onRisksActivate={props.onRisksActivate}
        />
      ) : null}
    </DashboardSourceSlot>
  );
}

interface QueueBodyProps {
  readonly panel: DashboardPanelsProps;
  readonly queue: MappedReviewDashboard;
  readonly reportId: string;
  readonly menu: ReactNode;
}

function QueueBody({ panel, queue, reportId, menu }: QueueBodyProps) {
  return (
    <div className="space-y-3">
      <LeadSummaryTable
        leads={queue.leads}
        expectedLeads={panel.weekly?.kpi.total}
        reportId={reportId}
        onMutated={panel.onRefreshDashboard}
        awaitingOnly={panel.queueFilter === "pending"}
        clearFilterHref={panel.queueHref}
        showGroupScope={panel.groupScopeVisible ?? true}
        queueLoaded={panel.queueLoaded ?? true}
        now={panel.now}
        menu={menu}
        notice={
          <AlertBar
            pendingLeads={queue.pendingLeads}
            reportId={reportId}
            ruleId={panel.reminderRuleId}
          />
        }
      />
      <DashboardReviewIssue ready={panel.reviewReady} source={panel.reviewSource} />
      <DashboardActivityIssue source={panel.activitySource} />
    </div>
  );
}

function DashboardQueuePanel({
  menu,
  ...props
}: DashboardPanelsProps & { readonly menu: ReactNode }) {
  const t = useTranslations("headDashboard");
  const reportId = props.weeklyReport?.reportId;
  return (
    <DashboardSourceSlot
      kind="leads"
      ready={props.queue !== undefined}
      source={props.queueSource}
      title={t("panels.summary")}
    >
      {props.queue && reportId ? (
        <QueueBody panel={props} queue={props.queue} reportId={reportId} menu={menu} />
      ) : null}
    </DashboardSourceSlot>
  );
}

export function DashboardFootnote({
  weekly,
}: {
  readonly weekly: MappedWeeklyDashboard | undefined;
}): JSX.Element | null {
  const t = useTranslations("headDashboard");
  const tc = useTranslations("common");
  if (!weekly) return null;
  const { decisionCount, markedProductCount } = weekly.kpi;
  return (
    <p className="text-compact text-[var(--color-muted-foreground)]">
      <span>{t("footer.decisions", { count: decisionCount })}</span>
      {markedProductCount > 0 ? (
        <span> {t("footer.marked", { count: markedProductCount })}</span>
      ) : null}{" "}
      <span>{figureScopeSentence(weekly.kpi.includesDrafts, tc)}</span>
    </p>
  );
}

function DashboardFigures({ model }: { readonly model: DashboardPanelsProps }) {
  const t = useTranslations("headDashboard");
  return (
    <div className="contents md:flex md:flex-col md:gap-2">
      <DashboardKpiPanel {...model} />
      {model.weeklyReport && model.weekly ? (
        <Link
          href={`${REPORTS_TRENDS_ROUTE}?periodTo=${toIsoDateString(model.weeklyReport.periodEnd)}`}
          className="relative max-md:mb-1 max-md:flex max-md:min-h-[var(--touch-target-min)] max-md:items-center self-start text-compact leading-3 text-[var(--color-brand-accent)] underline underline-offset-2 focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] md:size-auto md:self-end md:leading-4"
        >
          <span className="whitespace-nowrap">{t("trends.weekChanges")}</span>
        </Link>
      ) : null}
    </div>
  );
}

export function DashboardPanels({
  model,
  queueMenu,
}: {
  readonly model: DashboardPanelsProps;
  readonly queueMenu: ReactNode;
}): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <DashboardFigures model={model} />
      <DashboardHotBlock
        items={model.weekly?.blockedAtRisk}
        source={model.weeklySource}
        expanded={model.risksExpanded}
        onExpandedChange={model.onRisksExpandedChange}
      />
      <DashboardQueuePanel {...model} menu={queueMenu} />
      <DashboardFootnote weekly={model.weekly} />
    </div>
  );
}
