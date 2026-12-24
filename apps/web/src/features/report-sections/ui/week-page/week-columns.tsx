import { type JSX, type ReactNode, useId } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayList } from "../../../../shared/lib/format/stage/stage-label";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { useOverviewLayout } from "./overview-layout-context";

export interface WeekColumnsProps {
  readonly current: ReactNode;
  readonly next: ReactNode;
}

/** This week beside next week; the stylesheet stacks them on a narrow card. */
export function WeekColumns({ current, next }: WeekColumnsProps): JSX.Element {
  return (
    <div className="overview-week-columns px-4 pb-4 md:pt-1">
      <div className="min-w-0">{current}</div>
      <div className="min-w-0">{next}</div>
    </div>
  );
}

/** A quiet column title; the dates and the count stay readable without sight of them. */
export function WeekColumnTitle({
  week,
  period,
  count,
}: {
  readonly week: "previous" | "current" | "next";
  readonly period: string | null | undefined;
  readonly count: number;
}): JSX.Element {
  const tc = useTranslations("common");
  const labels = {
    previous: tc("weekTabs.last"),
    current: tc("weekTabs.current"),
    next: tc("weekTabs.next"),
  };
  return (
    <p title={period ?? undefined} className="py-1 text-xs font-semibold text-muted-foreground">
      {labels[week]}
      <span className="sr-only">
        {period ? `, ${period}` : ""}, {count}
      </span>
    </p>
  );
}

/** Record text with its priority beside it, or under it when the line is full. */
export function WeekItemText({
  text,
  priority,
}: {
  readonly text: string;
  readonly priority: string | undefined;
}): JSX.Element {
  return (
    <>
      <span className="min-w-0 flex-[1_1_12rem] whitespace-pre-wrap [overflow-wrap:anywhere] hyphens-auto">
        {text}
      </span>{" "}
      {priority === undefined ? null : (
        <span className="ml-auto shrink-0 text-xs text-[var(--color-status-at-risk-fg)]">
          {priority}
        </span>
      )}
    </>
  );
}

// Underlined only under the pointer or the focus: the week page stays quiet at rest.
export const QUIET_UNDERLINE =
  "decoration-transparent! [.overview-record-trigger:hover>&]:decoration-[var(--color-border-strong)]! [.overview-record-trigger:focus-visible>&]:decoration-[var(--color-border-strong)]!";

/** On the week page the stages are read aloud and shown in the record details. */
export function useStageDescription(
  item: StatusOverviewItem,
  activity: boolean | undefined,
): { readonly quiet: boolean; readonly id: string | undefined; readonly node: ReactNode } {
  const quiet = useOverviewLayout() === "week-page";
  const locale = useAppLocale();
  const id = useId();
  const listed = quiet && !activity && item.stageNames.length > 0;
  return {
    quiet,
    id: listed ? id : undefined,
    node: listed ? (
      <span id={id} className="sr-only">
        {stageDisplayList(item.stageNames, locale)}
      </span>
    ) : null,
  };
}
