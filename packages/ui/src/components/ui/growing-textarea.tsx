"use client";

import { useFieldControl } from "@weeklyreport/ui/components/ui/forms/field";
import { cn } from "@weeklyreport/ui/lib/utils";
import type { ComponentProps } from "react";
import type { JSX } from "react";
/** Grows with its value up to three lines; keeps the 16px/44px phone field floor. */
export function GrowingTextarea({ className, ...props }: ComponentProps<"textarea">): JSX.Element {
  return (
    <textarea
      rows={1}
      className={cn(
        "field-sizing-content min-h-[var(--touch-target-min)] max-h-[3lh] w-full resize-none text-base md:text-sm",
        className,
      )}
      {...props}
      {...useFieldControl(props)}
    />
  );
}
