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
      className="min-w-0 font-[family-name:var(--font-sans)] text-lg font-semibold tracking-tight text-[var(--color-foreground)] focus-visible:outline-none md:text-2xl"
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
      className="lead-week-header flex min-w-0 flex-col gap-0.5 pb-2 md:pt-2"
      data-layout-key="lead-report-header"
      data-layout-stability="position-size"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3">
        {/* On a phone a long title wraps beside the arrows and keeps the first field high. */}
        <div className="flex min-w-0 items-center gap-x-1 md:flex-wrap md:gap-x-2">
          <WeekTitle title={title} titleHint={titleHint} />
          {arrows}
        </div>
        {actions}
      </div>
      {stateLine}
    </header>
  );
}
