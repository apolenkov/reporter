import { cn } from "@weeklyreport/ui/lib/utils";
import type * as React from "react";

type TableProps = React.ComponentProps<"table"> & {
  /** Names the area that scrolls sideways when the table is wider than the page. */
  readonly label: string;
  /** Scrolls the rows inside a bounded area on wider screens, so a sticky header stays in view. */
  readonly stickyHeader?: boolean;
};

interface StickyEndProps {
  readonly stickyEnd?: boolean;
}

// The pinned last column stays opaque over scrolling cells, including on row
// hover and while its row menu is open; it rests below the sticky header.
const STICKY_END_CELL_CLASS =
  "sm:sticky sm:right-0 sm:z-0 sm:shadow-pinned-column sm:bg-card sm:group-hover/row:bg-[var(--color-surface-hover)] sm:group-has-[[data-state=open]]/row:bg-[color-mix(in_srgb,var(--color-muted)_45%,var(--color-card))]";
// The corner heading cell sits above other headings and pinned body cells.
const STICKY_END_HEAD_CLASS =
  "sm:sticky sm:right-0 sm:z-20 sm:shadow-pinned-column sm:bg-background";

/** Data table inside a bordered area that scrolls sideways by touch, wheel and keyboard. */
export function Table({
  label,
  className,
  stickyHeader = false,
  ...props
}: Readonly<TableProps>): React.JSX.Element {
  return (
    <div
      role="region"
      aria-label={label}
      // The browser scrolls a focused area with the arrow keys.
      tabIndex={0}
      className={cn(
        "relative overflow-x-auto rounded-lg border border-border bg-card focus-visible:-outline-offset-2",
        stickyHeader && "sm:max-h-[70dvh] sm:overflow-auto",
      )}
    >
      <table data-slot="table" className={cn("w-full text-left text-sm", className)} {...props} />
    </div>
  );
}

/** Heading row group. */
export function TableHeader({
  className,
  ...props
}: Readonly<React.ComponentProps<"thead">>): React.JSX.Element {
  return <thead className={cn("bg-background", className)} {...props} />;
}

/** Table row with a hairline below it. */
export function TableRow({
  className,
  ...props
}: Readonly<React.ComponentProps<"tr">>): React.JSX.Element {
  return (
    <tr className={cn("group/row border-b border-border last:border-0", className)} {...props} />
  );
}

/** Column heading. */
export function TableHead({
  className,
  stickyEnd = false,
  ...props
}: Readonly<React.ComponentProps<"th"> & StickyEndProps>): React.JSX.Element {
  return (
    <th
      scope="col"
      className={cn(
        "px-4 py-3 font-semibold text-foreground",
        stickyEnd && STICKY_END_HEAD_CLASS,
        className,
      )}
      {...props}
    />
  );
}

/** Data cell. */
export function TableCell({
  className,
  stickyEnd = false,
  ...props
}: Readonly<React.ComponentProps<"td"> & StickyEndProps>): React.JSX.Element {
  return (
    <td
      className={cn("px-4 py-3 align-top", stickyEnd && STICKY_END_CELL_CLASS, className)}
      {...props}
    />
  );
}
