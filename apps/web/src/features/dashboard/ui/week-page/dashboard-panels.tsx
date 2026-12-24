import type { WeeklyReportReadModel } from "@weeklyreport/shared";
import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import type { DashboardQueueFilter } from "../../../../shared/lib/navigation/dashboard-view-state";
import type { MappedReviewDashboard, MappedWeeklyDashboard } from "../../model/dashboard";
import { AlertBar } from "../alert-bar";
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

function DashboardKpiPanel(props: DashboardPanelsProps) {
  const t = useTranslations("headDashboard");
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
          risksHref={props.risksHref}
          queueFiltered={props.queueFilter === "pending"}
          risksExpanded={props.risksExpanded ?? false}
          onRisksActivate={props.onRisksActivate}
        />
      ) : null}
    </DashboardSourceSlot>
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
        <div className="space-y-3">
          <LeadSummaryTable
            leads={props.queue.leads}
            expectedLeads={props.weekly?.kpi.total}
            reportId={reportId}
            onMutated={props.onRefreshDashboard}
            awaitingOnly={props.queueFilter === "pending"}
            clearFilterHref={props.queueHref}
            showGroupScope={props.groupScopeVisible ?? true}
            queueLoaded={props.queueLoaded ?? true}
            now={props.now}
            menu={menu}
            notice={
              <AlertBar
                pendingLeads={props.queue.pendingLeads}
                reportId={reportId}
                ruleId={props.reminderRuleId}
              />
            }
          />
          <DashboardReviewIssue ready={props.reviewReady} source={props.reviewSource} />
          <DashboardActivityIssue source={props.activitySource} />
        </div>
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
  if (!weekly) return null;
  const { decisionCount, markedProductCount } = weekly.kpi;
  return (
    <p className="text-compact text-[var(--color-muted-foreground)]">
      <span>{t("footer.decisions", { count: decisionCount })}</span>
      {markedProductCount > 0 ? (
        <span> {t("footer.marked", { count: markedProductCount })}</span>
      ) : null}
    </p>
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
    <div className="flex flex-col gap-3 md:gap-4">
      <DashboardKpiPanel {...model} />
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
