import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import {
  KPI_CARD_CLASS,
  KPI_GRID_CLASS,
  QUEUE_ACTION_CELL_CLASS,
  QUEUE_ACTIONS_CLASS,
  QUEUE_META_CLASS,
  QUEUE_ROW_GRID_CLASS,
  RISKS_CARD_CLASS,
} from "./dashboard-source-slot/lead-row-format";

const PANEL_HEIGHT_CLASS = {
  alert: "h-12",
  blocked: "h-40",
} as const;

// "kpi" renders the loaded three-card grid; "leads" renders structured rows.
export type DashboardPanelKind = "kpi" | keyof typeof PANEL_HEIGHT_CLASS | "leads";

const QUEUE_SKELETON_ROW_KEYS = ["r1", "r2", "r3", "r4"] as const;
const KPI_SKELETON_CARDS = [
  { key: "submissions", className: KPI_CARD_CLASS },
  { key: "deadline", className: KPI_CARD_CLASS },
  { key: "risks", className: RISKS_CARD_CLASS },
] as const;

// Reserves the loaded KPI card grid and card surface instead of a fixed block.
function KpiCardsSkeleton() {
  return (
    <div className={KPI_GRID_CLASS} aria-hidden="true">
      {KPI_SKELETON_CARDS.map(({ key, className }) => (
        <div key={key} className={className}>
          <div className="flex w-full items-center gap-3 p-3">
            <Skeleton className="h-12 w-12 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-32 max-w-full" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// Reserves the loaded queue's row and action-track geometry instead of a
// monolithic block (dashboard-interaction-stability).
function LeadsQueueSkeleton() {
  return (
    <ul className="grid min-w-0 gap-2" aria-hidden="true">
      {QUEUE_SKELETON_ROW_KEYS.map((key) => (
        <li
          key={key}
          className="min-w-0 overflow-hidden rounded-[var(--radius)] border border-[var(--color-border)]"
        >
          <div className={QUEUE_ROW_GRID_CLASS}>
            <Skeleton className="h-9 w-3/4" />
            <Skeleton className="h-6 w-20 justify-self-end lg:justify-self-start" />
            <div className={QUEUE_META_CLASS}>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-4 w-24" />
            </div>
            <div className={QUEUE_ACTIONS_CLASS}>
              <div className={QUEUE_ACTION_CELL_CLASS}>
                <Skeleton className="h-[var(--dashboard-action-h)] w-full" />
              </div>
              <div className={QUEUE_ACTION_CELL_CLASS}>
                <Skeleton className="h-[var(--dashboard-action-h)] w-full" />
              </div>
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

const LOADING_ARIA_KEY = {
  kpi: "panels.loadingAria.kpi",
  alert: "panels.loadingAria.alert",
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
      className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-4"
    >
      {kind === "leads" ? (
        <LeadsQueueSkeleton />
      ) : (
        <Skeleton className={`w-full ${PANEL_HEIGHT_CLASS[kind]}`} />
      )}
    </div>
  );
}

interface DashboardPanelIssueProps {
  readonly kind: DashboardPanelKind;
  readonly testId?: string;
  readonly title: string;
  readonly description: string;
  readonly onRetry: () => void;
}

export function DashboardPanelIssue({
  kind,
  testId,
  title,
  description,
  onRetry,
}: DashboardPanelIssueProps): JSX.Element {
  return (
    <ErrorState
      data-testid={testId ?? `dashboard-${kind}-error`}
      heading="h2"
      title={title}
      description={description}
      onRetry={onRetry}
    />
  );
}
