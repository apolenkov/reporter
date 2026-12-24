import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import {
  QUEUE_ROW_CELL_CLASS,
  QUEUE_ROW_GRID_CLASS,
} from "./dashboard-source-slot/lead-row-format";
import { KPI_CARD_CLASS, KPI_GRID_CLASS } from "./week-page/kpi-tile";

// "kpi" renders the loaded four-tile grid; "leads" renders structured rows.
export type DashboardPanelKind = "kpi" | "blocked" | "leads";

const QUEUE_SKELETON_ROW_KEYS = ["r1", "r2", "r3", "r4"] as const;
const KPI_SKELETON_KEYS = ["submissions", "blocked", "risks", "returns"] as const;

// Reserves the loaded tile grid and card surface instead of a fixed block.
function KpiCardsSkeleton() {
  return (
    <div className={KPI_GRID_CLASS} aria-hidden="true">
      {KPI_SKELETON_KEYS.map((key) => (
        <div key={key} className={`${KPI_CARD_CLASS} space-y-2 px-3 py-3 md:px-4`}>
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-4 w-32 max-w-full" />
        </div>
      ))}
    </div>
  );
}

// Reserves the loaded queue's row geometry instead of a monolithic block
// (dashboard-interaction-stability).
function LeadsQueueSkeleton() {
  return (
    <ul className="@container min-w-0" aria-hidden="true">
      {QUEUE_SKELETON_ROW_KEYS.map((key) => (
        <li key={key} className="min-w-0 border-t border-[var(--color-border-subtle)]">
          <div className={QUEUE_ROW_GRID_CLASS}>
            <Skeleton className="h-4 w-32" />
            <Skeleton className={`h-4 w-28 ${QUEUE_ROW_CELL_CLASS.freshness}`} />
            <span className={`flex gap-x-3 @[60rem]:contents ${QUEUE_ROW_CELL_CLASS.status}`}>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-24" />
            </span>
            <Skeleton className={`h-4 w-16 ${QUEUE_ROW_CELL_CLASS.records}`} />
            <Skeleton className={`h-4 w-20 ${QUEUE_ROW_CELL_CLASS.action}`} />
            <Skeleton className={`size-[var(--touch-target-min)] ${QUEUE_ROW_CELL_CLASS.toggle}`} />
          </div>
        </li>
      ))}
    </ul>
  );
}

const LOADING_ARIA_KEY = {
  kpi: "panels.loadingAria.kpi",
  blocked: "panels.loadingAria.blocked",
  leads: "panels.loadingAria.leads",
} as const satisfies Record<DashboardPanelKind, string>;

export function DashboardPanelLoading({
  kind,
}: {
  readonly kind: DashboardPanelKind;
}): JSX.Element {
  const t = useTranslations("headDashboard");
  if (kind === "kpi") {
    return (
      <div data-testid="dashboard-kpi-loading" role="status" aria-label={t(LOADING_ARIA_KEY.kpi)}>
        <KpiCardsSkeleton />
      </div>
    );
  }
  return (
    <div
      data-testid={`dashboard-${kind}-loading`}
      role="status"
      aria-label={t(LOADING_ARIA_KEY[kind])}
      className={
        kind === "leads"
          ? "rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-4"
          : "pb-3"
      }
    >
      {kind === "leads" ? <LeadsQueueSkeleton /> : <Skeleton className="h-40 w-full" />}
    </div>
  );
}

interface DashboardPanelIssueProps {
  readonly kind: DashboardPanelKind;
  readonly testId?: string;
  /** Inside a card that has its own frame and title. */
  readonly nested?: boolean;
  readonly title: string;
  readonly description: string;
  readonly onRetry: () => void;
}

export function DashboardPanelIssue({
  kind,
  testId,
  nested = false,
  title,
  description,
  onRetry,
}: DashboardPanelIssueProps): JSX.Element {
  return (
    <ErrorState
      data-testid={testId ?? `dashboard-${kind}-error`}
      heading={nested ? "h3" : "h2"}
      className={nested ? "rounded-none border-0 bg-transparent px-0 pt-1" : undefined}
      title={title}
      description={description}
      onRetry={onRetry}
    />
  );
}
