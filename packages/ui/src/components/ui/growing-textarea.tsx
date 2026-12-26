"use client";

import { useFieldControl } from "@weeklyreport/ui/components/ui/forms/field";
import { cn } from "@weeklyreport/ui/lib/utils";
import type { ComponentProps } from "react";
import type { JSX } from "react";
/**
 * Grows with its value up to ten lines, then scrolls; keeps the 16px/44px phone
 * field floor. A long entry stays readable whole instead of hiding inside a
 * three-line window.
 */
export function GrowingTextarea({ className, ...props }: ComponentProps<"textarea">): JSX.Element {
  return (
    <textarea
      rows={1}
      className={cn(
        "field-sizing-content min-h-[var(--touch-target-min)] max-h-[10lh] w-full resize-none text-base md:text-sm",
        className,
      )}
      {...props}
      {...useFieldControl(props)}
    />
  );
}
