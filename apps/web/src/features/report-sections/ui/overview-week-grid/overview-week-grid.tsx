import { Tabs, TabsList, TabsTrigger } from "@weeklyreport/ui/components/ui/sheet/tabs";
import { type JSX, type ReactNode, useEffect, useId, useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { revealAndFocus } from "../../../../shared/ui/feedback/reveal-and-focus";
import type { StatusOverviewModel } from "../../model/status-overview-next-step/status-overview";
import { OverviewVisibleWeek } from "../overview-record-context/overview-record-context";
import { STATUS_OVERVIEW_COLUMNS } from "../status-overview-item-metadata/status-overview-layout";

const TABLE_BREAKPOINT = 1087;
function initialNarrowViewport(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia(`(max-width: ${String(TABLE_BREAKPOINT - 1)}px)`).matches;
}

function useNarrowWeekGrid() {
  const ref = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(initialNarrowViewport);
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

interface OverviewWeekGridProps {
  readonly children: ReactNode;
  readonly plans: number;
  readonly planCount: number;
  readonly answered: number;
  readonly planActionsBlocked?: boolean | undefined;
  readonly periods?: StatusOverviewModel["periods"];
  readonly showProgress: boolean;
  readonly firstPlanId: string | undefined;
  readonly hidePreviousColumn?: boolean | undefined;
  readonly nextCount?: number | undefined;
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
  nextCount,
}: OverviewWeekGridProps): JSX.Element {
  const t = useTranslations("leadOverview");
  const tc = useTranslations("common");
  const { ref, narrow } = useNarrowWeekGrid();
  const [week, setWeek] = useState("current");
  const id = useId();
  const visibleColumns = hidePreviousColumn
    ? STATUS_OVERVIEW_COLUMNS.filter((column) => column.source !== "previous")
    : STATUS_OVERVIEW_COLUMNS;
  const activeWeek = hidePreviousColumn && week === "previous" ? "current" : week;
  return (
    <div ref={ref} className="overview-table min-w-0" data-week={narrow ? activeWeek : undefined}>
      {showProgress && planCount > 0 && (
        <PlanProgress
          {...{ planCount, answered, plans, firstPlanId, planActionsBlocked }}
          onReveal={() => setWeek("current")}
        />
      )}
      <Tabs value={activeWeek} onValueChange={setWeek}>
        {narrow && (
          <TabsList
            aria-label={t("gr.rw")}
            className="overview-week-tabs mb-3 min-h-14 w-full group-data-[orientation=horizontal]/tabs:h-auto rounded-[var(--radius)] border border-[var(--color-border-strong)] bg-[var(--color-surface-muted)] p-1"
          >
            {visibleColumns.map((column) => (
              <TabsTrigger
                key={column.source}
                value={column.source}
                data-overview-week-tab={column.source}
                id={id + column.source}
                aria-controls={id}
                className="h-auto min-h-11 min-w-0 flex-col px-1 gap-0 self-stretch rounded-[var(--radius-sm)] data-[state=active]:bg-[var(--color-card)] data-[state=active]:shadow-xs"
              >
                <span className="max-w-full whitespace-normal text-center leading-tight wrap-anywhere hyphens-auto">
                  {tc(column.tabKey)}
                  {tabColumnSuffix(
                    column.source,
                    plans,
                    hidePreviousColumn ? nextCount : undefined,
                  )}
                </span>
                {periods?.[column.key] && (
                  <span className="max-w-full whitespace-normal text-center text-xs leading-tight wrap-anywhere">
                    {periods[column.key]}
                  </span>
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
  const t = useTranslations("leadOverview");
  return (
    <p className="mb-2 flex flex-wrap items-center gap-x-3 text-sm">
      <span aria-live="polite">{t("gr.ao", { answered, total: planCount })}</span>
      <span className="text-muted-foreground">{t("gr.hn")}</span>
      {firstPlanId && planActionsBlocked && <span>{t("gr.sc")}</span>}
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
          {t("gr.pa", { count: plans })}
        </a>
      )}
    </p>
  );
}
