import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import {
  QUEUE_ROW_CELL_CLASS,
  QUEUE_ROW_GRID_CLASS,
} from "./dashboard-source-slot/lead-row-format";
import { HOT_ROW_CLASS } from "./week-page/dashboard-hot-classes";
import { KPI_CARD_CLASS, KPI_GRID_CLASS } from "./week-page/kpi-tile";

// "kpi" renders the loaded four-tile grid; "leads" renders structured rows.
export type DashboardPanelKind = "kpi" | "blocked" | "leads";

const QUEUE_SKELETON_ROW_KEYS = ["r1", "r2", "r3", "r4"] as const;
const BLOCKED_SKELETON_ROW_KEYS = ["b1", "b2", "b3"] as const;
const KPI_SKELETON_KEYS = ["submissions", "blocked", "risks", "returns"] as const;
const KPI_BODY_CLASS = "flex h-full min-w-0 flex-col justify-start px-3 py-3 md:px-4";
const QUEUE_CARD_CLASS =
  "@container min-w-0 rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-card)] px-3.5 md:px-5";

// Reserves the loaded tile grid and the value/word and note lines of a tile.
function KpiCardsSkeleton(): JSX.Element {
  return (
    <div className={KPI_GRID_CLASS} aria-hidden="true">
      {KPI_SKELETON_KEYS.map((key) => (
        <div key={key} className={KPI_CARD_CLASS}>
          <div className={KPI_BODY_CLASS}>
            <span className="flex flex-wrap items-center gap-x-2">
              <Skeleton className="h-8 w-16" />
              <Skeleton className="h-4 w-24 max-w-full" />
            </span>
            <Skeleton className="h-4 w-32 max-w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

function QueueHeaderSkeleton(): JSX.Element {
  return (
    <header className="py-2" aria-hidden="true">
      <div className="relative flex flex-wrap items-center gap-x-3">
        <span className="flex min-h-[var(--touch-target-min)] min-w-0 items-center max-sm:flex-1 max-sm:basis-0">
          <Skeleton className="h-7 w-40 max-w-full" />
        </span>
        <span className="max-sm:order-1 max-sm:basis-full">
          <Skeleton className="h-5 w-28 max-w-full rounded-[var(--radius-pill)]" />
        </span>
        <span className="ml-auto shrink-0">
          <Skeleton className="size-[var(--touch-target-min)] rounded-[var(--radius-pill)]" />
        </span>
      </div>
    </header>
  );
}

function QueueRowSkeleton(): JSX.Element {
  return (
    <li className="min-w-0 border-t border-[var(--color-border-subtle)]">
      <div className={QUEUE_ROW_GRID_CLASS}>
        <Skeleton className="h-4 w-32 min-w-0 flex-1 basis-[calc(100%-4rem)]" />
        <Skeleton
          className={`h-4 w-28 @max-[60rem]:order-2 @max-[60rem]:basis-full ${QUEUE_ROW_CELL_CLASS.freshness}`}
        />
        <span
          className={`flex min-w-0 flex-wrap items-center gap-x-3 @max-[60rem]:order-3 @max-[60rem]:basis-full @[60rem]:contents ${QUEUE_ROW_CELL_CLASS.status}`}
        >
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-24" />
        </span>
        <Skeleton className={`h-4 w-16 @max-[60rem]:order-5 ${QUEUE_ROW_CELL_CLASS.records}`} />
        <span
          className={`flex min-h-[var(--touch-target-min)] items-center @max-[60rem]:order-6 @max-[60rem]:ml-auto ${QUEUE_ROW_CELL_CLASS.action}`}
        >
          <Skeleton className="h-4 w-20" />
        </span>
        <Skeleton
          className={`size-[var(--touch-target-min)] shrink-0 @max-[60rem]:order-1 ${QUEUE_ROW_CELL_CLASS.toggle}`}
        />
      </div>
    </li>
  );
}

// Reserves the loaded queue heading, one group line and its row geometry.
function LeadsQueueSkeleton(): JSX.Element {
  return (
    <div aria-hidden="true">
      <QueueHeaderSkeleton />
      <div className="flex items-center border-t border-[var(--color-border-subtle)] pt-2.5 pb-1.5">
        <Skeleton className="h-4 w-48 max-w-full" />
      </div>
      <ul className="min-w-0">
        {QUEUE_SKELETON_ROW_KEYS.map((key) => (
          <QueueRowSkeleton key={key} />
        ))}
      </ul>
    </div>
  );
}

// The first rows of the loaded issue list; the shared row grid keeps its wrap points.
function BlockedRowsSkeleton(): JSX.Element {
  return (
    <ul aria-hidden="true">
      {BLOCKED_SKELETON_ROW_KEYS.map((key) => (
        <li key={key} className={HOT_ROW_CLASS}>
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 w-full max-w-72" />
          <Skeleton className="h-4 w-24 @[52rem]:justify-self-end" />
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
      className={kind === "leads" ? QUEUE_CARD_CLASS : undefined}
    >
      {kind === "leads" ? <LeadsQueueSkeleton /> : <BlockedRowsSkeleton />}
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
