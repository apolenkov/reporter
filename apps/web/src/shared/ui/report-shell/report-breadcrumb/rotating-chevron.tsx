import { ChevronDown } from "lucide-react";
import type { JSX } from "react";

// Shared rotating chevron keeps accordion direction, transition, and aria-hidden
// behavior in one place; static split-button glyphs stay separate.
export function RotatingChevron({ expanded }: { readonly expanded: boolean }): JSX.Element {
  return (
    <ChevronDown
      aria-hidden="true"
      data-print-hide="true"
      className="h-4 w-4 text-[var(--color-muted-foreground)] transition-transform duration-300 motion-reduce:transition-none"
      style={{ transform: expanded ? "rotate(0deg)" : "rotate(-90deg)" }}
    />
  );
}
