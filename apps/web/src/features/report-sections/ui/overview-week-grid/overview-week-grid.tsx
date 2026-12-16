import { Tabs, TabsList, TabsTrigger } from "@weeklyreport/ui/components/ui/sheet/tabs";
import { type JSX, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { revealAndFocus } from "../../../../shared/ui/feedback/reveal-and-focus";
import type { StatusOverviewModel } from "../../model/status-overview-next-step/status-overview";
import { OverviewVisibleWeek } from "../overview-record-context/overview-record-context";
import { STATUS_OVERVIEW_COLUMNS } from "../status-overview-item-metadata/status-overview-layout";

const TABLE_BREAKPOINT = 1087;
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
    return () => observer.disconnect();
  }, []);
  return { ref, narrow };
}

export function OverviewWeekGrid({
  children,
  plans,
  planCount,
  answered,
  planActionsBlocked,
  periods,
  showProgress,
  firstPlanId,
  hidePreviousColumn,
}: {
  readonly children: ReactNode;
  readonly plans: number;
  readonly planCount: number;
  readonly answered: number;
  readonly planActionsBlocked?: boolean | undefined;
  readonly periods?: StatusOverviewModel["periods"];
  readonly showProgress: boolean;
  readonly firstPlanId: string | undefined;
  readonly hidePreviousColumn?: boolean | undefined;
}): JSX.Element {
  const { ref, narrow } = useNarrowWeekGrid();
  const [week, setWeek] = useState("current");
  const id = useId();
  const visibleColumns = hidePreviousColumn
    ? STATUS_OVERVIEW_COLUMNS.filter((column) => column.source !== "previous")
    : STATUS_OVERVIEW_COLUMNS;
  const activeWeek = hidePreviousColumn && week === "previous" ? "current" : week;
  return (
    <div ref={ref} className="overview-table min-w-0" data-week={activeWeek}>
      {showProgress && planCount > 0 && (
        <PlanProgress
          {...{ planCount, answered, plans, firstPlanId, planActionsBlocked }}
          onReveal={() => setWeek("current")}
        />
      )}
      <Tabs value={activeWeek} onValueChange={setWeek}>
        {narrow && (
          <TabsList aria-label="Reporting week" className="overview-week-tabs min-h-14 w-full">
            {visibleColumns.map((column) => (
              <TabsTrigger
                key={column.source}
                value={column.source}
                data-overview-week-tab={column.source}
                id={id + column.source}
                aria-controls={id}
                className="min-h-11 min-w-0 flex-col gap-0"
              >
                <span>
                  {column.label}
                  {column.source === "current" && plans > 0 ? ` (${plans})` : ""}
                </span>
                {periods?.[column.key] && (
                  <small className="max-w-full whitespace-normal text-center leading-tight">
                    {periods[column.key]}
                  </small>
                )}
              </TabsTrigger>
            ))}
          </TabsList>
        )}
        <div
          id={id}
          role={narrow ? "tabpanel" : undefined}
          aria-labelledby={narrow ? id + activeWeek : undefined}
        >
          <OverviewVisibleWeek.Provider value={narrow ? activeWeek : null}>
            {children}
          </OverviewVisibleWeek.Provider>
        </div>
      </Tabs>
    </div>
  );
}

function PlanProgress({
  planCount,
  answered,
  planActionsBlocked,
  plans,
  firstPlanId,
  onReveal,
}: {
  readonly planCount: number;
  readonly answered: number;
  readonly planActionsBlocked?: boolean | undefined;
  readonly plans: number;
  readonly firstPlanId: string | undefined;
  readonly onReveal: () => void;
}) {
  return (
    <p className="mb-2 flex flex-wrap items-center gap-x-3 text-sm">
      <span aria-live="polite">
        {answered} of {planCount} answered
      </span>
      <span className="text-muted-foreground">
        Unanswered plans without a continuation are submitted as Not answered. Carried items need a
        status before submission.
      </span>
      {firstPlanId && planActionsBlocked && (
        <span>Save or cancel your changes to answer another plan.</span>
      )}
      {firstPlanId && !planActionsBlocked && (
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
          {plans} {plans === 1 ? "plan" : "plans"} to answer
        </a>
      )}
    </p>
  );
}
