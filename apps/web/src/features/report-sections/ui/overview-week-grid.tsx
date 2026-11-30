import {
  Tabs,
  TabsList,
  TabsTrigger,
} from "@weeklyreport/ui/components/ui/tabs";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";

import { revealAndFocus } from "../../../shared/ui/feedback/reveal-and-focus";
import type { StatusOverviewModel } from "../model/status-overview";
import { OverviewVisibleWeek } from "./overview-record-context";
import { STATUS_OVERVIEW_COLUMNS } from "./status-overview-layout";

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
  periods,
  showProgress,
  firstPlanId,
}: {
  readonly children: ReactNode;
  readonly plans: number;
  readonly planCount: number;
  readonly periods?: StatusOverviewModel["periods"];
  readonly showProgress: boolean;
  readonly firstPlanId: string | undefined;
}) {
  const { ref, narrow } = useNarrowWeekGrid();
  const [week, setWeek] = useState("current");
  const id = useId();
  return (
    <div ref={ref} className="overview-table min-w-0" data-week={week}>
      {showProgress && planCount > 0 && (
        <PlanProgress
          {...{ planCount, plans, firstPlanId }}
          onReveal={() => setWeek("current")}
        />
      )}
      <Tabs value={week} onValueChange={setWeek}>
        {narrow && (
          <TabsList
            aria-label="Reporting week"
            className="overview-week-tabs min-h-14 w-full"
          >
            {STATUS_OVERVIEW_COLUMNS.map((column) => (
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
                  {column.source === "current" && plans > 0
                    ? ` (${plans})`
                    : ""}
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
          aria-labelledby={narrow ? id + week : undefined}
        >
          <OverviewVisibleWeek.Provider value={narrow ? week : null}>
            {children}
          </OverviewVisibleWeek.Provider>
        </div>
      </Tabs>
    </div>
  );
}

function PlanProgress({
  planCount,
  plans,
  firstPlanId,
  onReveal,
}: {
  readonly planCount: number;
  readonly plans: number;
  readonly firstPlanId: string | undefined;
  readonly onReveal: () => void;
}) {
  return (
    <p className="mb-2 flex flex-wrap items-center gap-x-3 text-sm">
      <span aria-live="polite">
        {planCount - plans} of {planCount} answered
      </span>
      <span className="text-muted-foreground">
        Unanswered plans go as Not answered.
      </span>
      {firstPlanId && (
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
