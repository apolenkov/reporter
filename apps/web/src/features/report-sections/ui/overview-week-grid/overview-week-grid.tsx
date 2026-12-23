import { Tabs, TabsList, TabsTrigger } from "@weeklyreport/ui/components/ui/sheet/tabs";
import { type JSX, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { revealAndFocus } from "../../../../shared/ui/feedback/reveal-and-focus";
import { useStickyWeekTabsRef } from "../../../../shared/ui/report-shell/report-breadcrumb/report-toolbar";
import type { StatusOverviewModel } from "../../model/status-overview-next-step/status-overview";
import { OverviewVisibleWeek } from "../overview-record-context/overview-record-context";
import { STATUS_OVERVIEW_COLUMNS } from "../status-overview-item-metadata/status-overview-layout";

const TABLE_BREAKPOINT = 1087;
type StatusColumn = (typeof STATUS_OVERVIEW_COLUMNS)[number];

// Visual visibility is entirely CSS-driven; this flag tells roles, open record
// panels and imperative focus whether the week tabs are currently shown.
function useNarrowWeekGrid() {
  const ref = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) setNarrow(entry.contentRect.width < TABLE_BREAKPOINT);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, []);
  return { ref, narrow };
}

function tabColumnSuffix(
  source: "previous" | "current" | "next",
  plans: number,
  nextCount: number | undefined,
): string {
  if (source === "current" && plans > 0) return ` (${String(plans)})`;
  if (source === "next" && nextCount !== undefined && nextCount > 0) {
    return ` (${String(nextCount)})`;
  }
  return "";
}

interface WeekTabProps {
  readonly id: string;
  readonly column: StatusColumn;
  readonly suffix: string;
  readonly period: string | null | undefined;
}

function WeekTab({ id, column, suffix, period }: WeekTabProps) {
  const tc = useTranslations("common");
  return (
    <TabsTrigger
      value={column.source}
      data-overview-week-tab={column.source}
      id={id + column.source}
      aria-controls={id}
      className="h-auto min-h-11 min-w-0 flex-col px-1 gap-0 self-stretch rounded-[var(--radius-sm)] data-[state=active]:bg-[var(--color-card)] data-[state=active]:shadow-xs"
    >
      <span className="max-w-full whitespace-normal text-center leading-tight wrap-anywhere hyphens-auto">
        {tc(column.tabKey)}
        {suffix}
      </span>
      {period && (
        <span className="max-w-full whitespace-normal text-center text-xs leading-tight wrap-anywhere hyphens-auto">
          {period}
        </span>
      )}
    </TabsTrigger>
  );
}

interface WeekTabsListProps {
  readonly id: string;
  readonly columns: readonly StatusColumn[];
  readonly plans: number;
  readonly hidePreviousColumn?: boolean | undefined;
  readonly nextCount?: number | undefined;
  readonly periods?: StatusOverviewModel["periods"] | undefined;
}

function WeekTabsList({
  id,
  columns,
  plans,
  hidePreviousColumn,
  nextCount,
  periods,
}: WeekTabsListProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const tabsRef = useStickyWeekTabsRef();
  return (
    <TabsList
      ref={tabsRef}
      aria-label={t("gr.rw")}
      className="overview-week-tabs mb-3 min-h-14 w-full group-data-[orientation=horizontal]/tabs:h-auto rounded-[var(--radius)] border border-[var(--color-border-strong)] bg-[var(--color-surface-muted)] p-1"
    >
      {columns.map((column) => (
        <WeekTab
          key={column.source}
          id={id}
          column={column}
          suffix={tabColumnSuffix(column.source, plans, hidePreviousColumn ? nextCount : undefined)}
          period={periods?.[column.key]}
        />
      ))}
    </TabsList>
  );
}

interface OverviewWeekGridProps {
  readonly children: ReactNode;
  readonly plans: number;
  readonly planCount: number;
  readonly answered: number;
  readonly planActionsBlocked?: boolean | undefined;
  readonly periods?: StatusOverviewModel["periods"] | undefined;
  readonly showProgress: boolean;
  readonly firstPlanId: string | undefined;
  readonly hidePreviousColumn?: boolean | undefined;
  readonly nextCount?: number | undefined;
  readonly stackWeeks?: boolean | undefined;
}

function activeWeekOf(week: string, hidePreviousColumn: boolean | undefined): string {
  if (hidePreviousColumn && week === "previous") return "current";
  return week;
}

interface WeekGridTabsProps extends WeekTabsListProps {
  readonly narrow: boolean;
  readonly tabbed: boolean;
  readonly activeWeek: string;
  readonly onWeekChange: (week: string) => void;
  readonly children: ReactNode;
}

function WeekGridTabs(props: WeekGridTabsProps): JSX.Element {
  const { id, narrow, tabbed, activeWeek, onWeekChange, children } = props;
  const showTabs = narrow && tabbed;
  return (
    <Tabs value={activeWeek} onValueChange={onWeekChange}>
      {tabbed && <WeekTabsList {...props} />}
      <div
        id={id}
        role={showTabs ? "tabpanel" : undefined}
        aria-labelledby={showTabs ? id + activeWeek : undefined}
      >
        <OverviewVisibleWeek.Provider value={showTabs ? activeWeek : null}>
          {children}
        </OverviewVisibleWeek.Provider>
      </div>
    </Tabs>
  );
}

function visibleColumnsFor(hidePreviousColumn: boolean | undefined): readonly StatusColumn[] {
  return hidePreviousColumn
    ? STATUS_OVERVIEW_COLUMNS.filter((column) => column.source !== "previous")
    : STATUS_OVERVIEW_COLUMNS;
}

function useWeekSelection({ hidePreviousColumn, stackWeeks }: OverviewWeekGridProps) {
  const { ref, narrow } = useNarrowWeekGrid();
  const [week, setWeek] = useState("current");
  const id = useId();
  // The server cannot measure the grid, so the tabs are always in the markup of a
  // grid that uses them, and the container query decides when they show.
  const tabbed = stackWeeks !== true;
  const activeWeek = activeWeekOf(week, hidePreviousColumn);
  return { ref, narrow, setWeek, id, tabbed, activeWeek };
}

export function OverviewWeekGrid(props: OverviewWeekGridProps): JSX.Element {
  const { children, planCount, showProgress, hidePreviousColumn } = props;
  const { ref, narrow, setWeek, id, tabbed, activeWeek } = useWeekSelection(props);
  return (
    <div
      ref={ref}
      className="overview-table min-w-0"
      data-week={tabbed ? activeWeek : undefined}
      data-narrow={tabbed && narrow ? "true" : undefined}
    >
      {showProgress && planCount > 0 && (
        <PlanProgress
          {...props}
          onReveal={() => {
            setWeek("current");
          }}
        />
      )}
      <WeekGridTabs
        {...props}
        {...{ id, narrow, tabbed, activeWeek }}
        columns={visibleColumnsFor(hidePreviousColumn)}
        onWeekChange={setWeek}
      >
        {children}
      </WeekGridTabs>
    </div>
  );
}

function RevealPlansLink({
  plans,
  firstPlanId,
  onReveal,
}: {
  readonly plans: number;
  readonly firstPlanId: string;
  readonly onReveal: () => void;
}) {
  const t = useTranslations("leadOverview");
  return (
    <a
      className="font-semibold text-primary underline underline-offset-4"
      href={`#${firstPlanId}`}
      onClick={(event) => {
        event.preventDefault();
        onReveal();
        requestAnimationFrame(() => {
          const target = document.getElementById(firstPlanId);
          revealAndFocus(target, {
            scope: target?.closest("article") ?? null,
          });
        });
      }}
    >
      {t("gr.pa", { count: plans })}
    </a>
  );
}

interface PlanProgressProps {
  readonly planCount: number;
  readonly answered: number;
  readonly planActionsBlocked?: boolean | undefined;
  readonly plans: number;
  readonly firstPlanId: string | undefined;
  readonly onReveal: () => void;
}

function PlanProgress({
  planCount,
  answered,
  planActionsBlocked,
  plans,
  firstPlanId,
  onReveal,
}: PlanProgressProps): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <p className="mb-2 flex flex-wrap items-center gap-x-3 text-sm">
      <span aria-live="polite">{t("gr.ao", { answered, total: planCount })}</span>
      <span className="text-muted-foreground">{t("gr.hn")}</span>
      {firstPlanId && planActionsBlocked && <span>{t("gr.sc")}</span>}
      {firstPlanId && !planActionsBlocked && (
        <RevealPlansLink plans={plans} firstPlanId={firstPlanId} onReveal={onReveal} />
      )}
    </p>
  );
}
