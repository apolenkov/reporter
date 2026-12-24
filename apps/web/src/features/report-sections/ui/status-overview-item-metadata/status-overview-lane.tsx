import type { ReactNode } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useOverviewLayout } from "../week-page/overview-layout-context";
import { WeekColumnTitle } from "../week-page/week-columns";
import type { WeekColumn } from "../week-page/week-lane-entries";
import {
  STATUS_OVERVIEW_COLUMN_HEADER_IDS,
  type STATUS_OVERVIEW_COLUMNS,
} from "./status-overview-layout";

// One timeline cell of a week, named by its column heading.
export function Lane({
  column,
  className,
  children,
}: {
  readonly column: (typeof STATUS_OVERVIEW_COLUMNS)[number];
  readonly className: string;
  readonly children: ReactNode;
}): JSX.Element {
  return (
    <div
      data-overview-lineage-lane={column.source}
      role="group"
      aria-labelledby={STATUS_OVERVIEW_COLUMN_HEADER_IDS[column.key]}
      className={className}
    >
      {children}
    </div>
  );
}

function ClassicWeekHeading({
  label,
  period,
  count,
}: {
  readonly label: string;
  readonly period: string | null | undefined;
  readonly count: number;
}) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2 bg-[var(--color-surface-muted)]/55 px-4 py-1.5">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-xs font-bold uppercase tracking-[0.07em] text-[var(--color-muted-foreground)]">
          {label}
        </span>
        {period ? (
          <span className="text-xs text-[var(--color-muted-foreground)]">· {period}</span>
        ) : null}
      </div>
      <span className="text-xs text-[var(--color-muted-foreground)]">{count}</span>
    </div>
  );
}

export function WeekHeading({
  column,
  period,
  count,
}: {
  readonly column: WeekColumn;
  readonly period: string | null | undefined;
  readonly count: number;
}): JSX.Element {
  const tc = useTranslations("common");
  const quiet = useOverviewLayout() === "week-page";
  if (quiet) return <WeekColumnTitle week={column.source} period={period} count={count} />;
  return <ClassicWeekHeading label={tc(column.tabKey)} period={period} count={count} />;
}

export function EmptyWeekNote({
  source,
  previousNotice,
}: {
  readonly source: WeekColumn["source"];
  readonly previousNotice: string | null | undefined;
}): JSX.Element {
  const t = useTranslations("leadOverview");
  const quiet = useOverviewLayout() === "week-page";
  const text = () => {
    if (source === "previous") return previousNotice ?? t("ln.np");
    return source === "current" ? t("ln.nc") : t("ln.nt");
  };
  return (
    <p className={`${quiet ? "" : "px-4 "}py-2 text-compact text-[var(--color-muted-foreground)]`}>
      {text()}
    </p>
  );
}
