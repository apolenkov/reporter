"use client";

import type { JSX, ReactNode } from "react";

import { WholeWords } from "../../../../../../shared/ui/layout/whole-words";
import { useStickyScrollOffset } from "../../../../../../shared/ui/report-shell/report-breadcrumb/report-toolbar";

export interface LeadWeekHeaderProps {
  readonly title: string;
  readonly range?: string | undefined;
  readonly titleHint?: string | undefined; // week number, goes to the title attribute
  readonly arrows: ReactNode;
  readonly stateLine: ReactNode;
  readonly actions: ReactNode;
}

function WeekTitle({
  title,
  titleHint,
  range,
}: Pick<LeadWeekHeaderProps, "title" | "titleHint" | "range">) {
  const prefix = range && title.endsWith(range) ? title.slice(0, -range.length) : "";
  return (
    <h1
      tabIndex={-1}
      data-report-heading=""
      title={titleHint}
      aria-label={title}
      className="app-page-heading text-[var(--color-foreground)] focus-visible:outline-none"
    >
      {prefix && <span className="max-md:sr-only">{prefix}</span>}
      <WholeWords text={title.slice(prefix.length)} />
    </h1>
  );
}

export function LeadWeekHeader({
  title,
  range,
  titleHint,
  arrows,
  stateLine,
  actions,
}: LeadWeekHeaderProps): JSX.Element {
  const headerRef = useStickyScrollOffset(true);
  return (
    <header
      ref={headerRef}
      className="lead-week-header flex min-w-0 flex-col md:gap-2 md:pb-1"
      data-layout-key="lead-report-header"
      data-layout-stability="position-size"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
        {/* On a phone a long title wraps beside the arrows and keeps the first field high. */}
        <div className="flex min-w-0 items-center gap-2 md:flex-wrap">
          <WeekTitle range={range} title={title} titleHint={titleHint} />
          {arrows}
        </div>
        {actions}
      </div>
      {stateLine}
    </header>
  );
}
