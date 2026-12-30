import { type JSX, type ReactNode, useId } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayList } from "../../../../shared/lib/format/stage/stage-label";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { StageIcon } from "../overview-record-context/overview-stages";
import { useOverviewLayout } from "./overview-layout-context";

export interface WeekColumnsProps {
  readonly current: ReactNode;
  readonly next: ReactNode;
}

/** This week beside next week; the stylesheet stacks them on a narrow card. */
export function WeekColumns({ current, next }: WeekColumnsProps): JSX.Element {
  return (
    <div className="overview-week-columns p-4">
      {current}
      {next}
    </div>
  );
}

/** A quiet column title; the dates and the count stay readable without sight of them. */
interface WeekColumnTitleProps {
  readonly week: "previous" | "current" | "next";
  readonly period: string | null | undefined;
  readonly count: number;
}

export function WeekColumnTitle({ week, period, count }: WeekColumnTitleProps): JSX.Element {
  const tc = useTranslations("common");
  const labels = {
    previous: tc("weekTabs.last"),
    current: tc("weekTabs.current"),
    next: tc("weekTabs.next"),
  };
  return (
    <p
      title={period ?? undefined}
      className={
        week === "previous"
          ? "text-compact font-semibold text-muted-foreground"
          : "text-sm font-semibold text-foreground"
      }
    >
      {labels[week]}
      <span className="sr-only">
        {period ? `, ${period}` : ""}, {count}
      </span>
    </p>
  );
}

interface WeekItemTextProps {
  readonly stages: readonly string[];
  readonly text: string;
  readonly priority: boolean;
}

/** Keep the priority with the last word instead of reserving a column for it. */
export function WeekItemText({ text, priority, stages }: WeekItemTextProps): JSX.Element {
  const t = useTranslations("leadOverview");
  return (
    <span className="min-w-0 whitespace-pre-wrap wrap-anywhere">
      {text}
      {priority && (
        // Without nowrap the text's anywhere-wrap could cut the joined signature
        // inside the word, which the word joiner alone does not prevent here.
        <span className="whitespace-nowrap ps-2 text-xs text-[var(--color-status-at-risk-fg)]">
          {"\u2060"}
          {t("sh.pr")}
        </span>
      )}
      {stages.length > 0 && (
        <span
          aria-hidden="true"
          className="[&>svg]:ms-1 [&>svg]:inline-block [&>svg]:align-text-bottom"
        >
          {stages.map((name) => (
            <StageIcon key={name} name={name} />
          ))}
        </span>
      )}
    </span>
  );
}

/** The inline icons have hover titles. Announce their names once as a single description. */
export function useStageDescription(
  item: StatusOverviewItem,
  activity: boolean | undefined,
): {
  readonly quiet: boolean;
  readonly names: readonly string[];
  readonly id: string | undefined;
  readonly node: ReactNode;
} {
  const quiet = useOverviewLayout() === "week-page";
  const locale = useAppLocale();
  const id = useId();
  const names = quiet && !activity ? [...new Set(item.stageNames)] : [];
  const listed = names.length > 0;
  return {
    quiet,
    names,
    id: listed ? id : undefined,
    node: listed ? (
      <span id={id} className="sr-only">
        {stageDisplayList(names, locale)}
      </span>
    ) : null,
  };
}
