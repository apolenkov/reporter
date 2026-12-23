import { cn } from "@weeklyreport/ui/lib/utils";
import type * as React from "react";

type TableProps = React.ComponentProps<"table"> & {
  /** Names the area that scrolls sideways when the table is wider than the page. */
  readonly label: string;
};

/** Data table inside a bordered area that scrolls sideways by touch, wheel and keyboard. */
export function Table({ label, className, ...props }: Readonly<TableProps>): React.JSX.Element {
  return (
    <div
      role="region"
      aria-label={label}
      // The browser scrolls a focused area with the arrow keys.
      tabIndex={0}
      className="relative overflow-x-auto rounded-lg border border-border bg-card focus-visible:-outline-offset-2"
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
  return <tr className={cn("border-b border-border last:border-0", className)} {...props} />;
}

/** Column heading. */
export function TableHead({
  className,
  ...props
}: Readonly<React.ComponentProps<"th">>): React.JSX.Element {
  return (
    <th
      scope="col"
      className={cn("px-4 py-3 font-semibold text-foreground", className)}
      {...props}
    />
  );
}

/** Data cell. */
export function TableCell({
  className,
  ...props
}: Readonly<React.ComponentProps<"td">>): React.JSX.Element {
  return <td className={cn("px-4 py-3 align-top", className)} {...props} />;
}
