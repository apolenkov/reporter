"use client";

import type { JSX, ReactNode } from "react";

import { WholeWords } from "../../../../../../shared/ui/layout/whole-words";

export interface LeadWeekHeaderProps {
  readonly title: string;
  readonly titleHint?: string | undefined; // week number, goes to the title attribute
  readonly arrows: ReactNode;
  readonly stateLine: ReactNode;
  readonly actions: ReactNode;
}

function WeekTitle({ title, titleHint }: Pick<LeadWeekHeaderProps, "title" | "titleHint">) {
  return (
    <h1
      tabIndex={-1}
      data-report-heading=""
      title={titleHint}
      className="app-page-heading text-[var(--color-foreground)] focus-visible:outline-none"
    >
      <WholeWords text={title} />
    </h1>
  );
}

export function LeadWeekHeader({
  title,
  titleHint,
  arrows,
  stateLine,
  actions,
}: LeadWeekHeaderProps): JSX.Element {
  return (
    <header
      className="lead-week-header flex min-w-0 flex-col gap-2 pb-2"
      data-layout-key="lead-report-header"
      data-layout-stability="position-size"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {/* On a phone a long title wraps beside the arrows and keeps the first field high. */}
        <div className="flex min-w-0 items-center gap-2 md:flex-wrap">
          <WeekTitle title={title} titleHint={titleHint} />
          {arrows}
        </div>
        {actions}
      </div>
      {stateLine}
    </header>
  );
}
