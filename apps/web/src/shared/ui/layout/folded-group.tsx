"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type ReactNode, useId, useState } from "react";

import { RotatingChevron } from "../report-shell/report-breadcrumb/rotating-chevron";

// One quiet line that stands in for entries without news and opens on request.
// Paper has nothing to say about them, so the whole group stays off the print.
export function FoldedGroup({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}): JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  return (
    <div data-print-empty="true">
      <Button
        type="button"
        variant="bare"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((current) => !current)}
        className="flex min-h-[var(--touch-target-min)] w-full items-center justify-between gap-3 rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-4 py-2 text-left text-compact font-semibold text-[var(--color-muted-foreground)] hover:bg-[var(--color-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      >
        <span>{label}</span>
        <RotatingChevron expanded={expanded} />
      </Button>
      <div id={panelId} hidden={!expanded}>
        {expanded ? children : null}
      </div>
    </div>
  );
}
