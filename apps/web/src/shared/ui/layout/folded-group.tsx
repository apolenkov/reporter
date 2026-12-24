"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { ChevronDown } from "lucide-react";
import { type JSX, type ReactNode, useId, useState } from "react";

import { useHydratedClient } from "../../hooks/browser/use-hydrated-client";
import { useJumpTarget } from "../../hooks/browser/use-jump-target";
import { RotatingChevron } from "../report-shell/report-breadcrumb/rotating-chevron";

/** The disclosure arrow of a list row: one size, one column, down when closed. */
export function RowChevron({ expanded }: { readonly expanded: boolean }): JSX.Element {
  return (
    <span
      aria-hidden="true"
      className="flex size-[var(--touch-target-min)] shrink-0 items-center justify-center text-[var(--color-muted-foreground)]"
    >
      <ChevronDown
        aria-hidden="true"
        data-print-hide="true"
        className={`size-5 transition-transform motion-reduce:transition-none ${expanded ? "rotate-180" : ""}`}
      />
    </span>
  );
}

const BOX_CLASS =
  "rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-background)] px-4 py-2 font-semibold text-[var(--color-muted-foreground)]";
const LINE_CLASS = "rounded-none text-[var(--color-muted-foreground)]";

interface FoldToggleProps {
  readonly label: string;
  readonly detail: string | undefined;
  readonly line: boolean;
  readonly expanded: boolean;
  readonly panelId: string;
  readonly onToggle: () => void;
}

function FoldToggle({ label, detail, line, expanded, panelId, onToggle }: FoldToggleProps) {
  const hydrated = useHydratedClient();
  return (
    <Button
      type="button"
      variant="bare"
      disabled={!hydrated}
      aria-expanded={expanded}
      aria-controls={panelId}
      onClick={onToggle}
      className={`flex min-h-[var(--touch-target-min)] w-full items-center justify-between gap-2 text-left text-compact disabled:opacity-100 hover:bg-[var(--color-surface-muted)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] ${line ? LINE_CLASS : BOX_CLASS}`}
    >
      <span className="min-w-0 [overflow-wrap:anywhere] hyphens-auto">
        {line ? <b className="font-semibold text-[var(--color-foreground)]">{label}</b> : label}
        {detail === undefined ? null : ` — ${detail}`}
      </span>
      {line ? <RowChevron expanded={expanded} /> : <RotatingChevron expanded={expanded} />}
    </Button>
  );
}

interface FoldedGroupProps {
  readonly label: string;
  /** Said after the label, in a quieter voice. */
  readonly detail?: string | undefined;
  /** A row of a list instead of a box of its own. */
  readonly line?: boolean | undefined;
  readonly defaultExpanded?: boolean | undefined;
  /** Anchors inside the group: a jump to one of them opens it. */
  readonly revealIds?: readonly string[] | undefined;
  readonly children: ReactNode;
}

// One quiet line that stands in for entries without news and opens on request.
// Paper has nothing to say about them, so the whole group stays off the print.
export function FoldedGroup(props: FoldedGroupProps): JSX.Element {
  const { label, detail, line = false, revealIds, children } = props;
  const [expanded, setExpanded] = useState(props.defaultExpanded ?? false);
  const panelId = useId();
  useJumpTarget((targetId) => {
    if (revealIds?.includes(targetId)) setExpanded(true);
  });
  return (
    <div data-print-empty="true">
      <FoldToggle
        label={label}
        detail={detail}
        line={line}
        expanded={expanded}
        panelId={panelId}
        onToggle={() => {
          setExpanded((current) => !current);
        }}
      />
      <div id={panelId} hidden={!expanded}>
        {expanded ? children : null}
      </div>
    </div>
  );
}
