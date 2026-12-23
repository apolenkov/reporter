"use client";

import { useFieldControl } from "@weeklyreport/ui/components/ui/forms/field";
import { cn } from "@weeklyreport/ui/lib/utils";
import { Switch as SwitchPrimitive } from "radix-ui";
import type * as React from "react";

// 16px text keeps iOS Safari from zooming the page when a field takes focus.
const CONTROL_CLASS =
  "w-full min-w-0 rounded-md border border-input bg-card px-3 text-base text-ellipsis text-foreground transition-colors placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled) aria-invalid:border-destructive md:text-sm";
const LINE_CLASS = "min-h-(--touch-target-min) py-1.5 md:min-h-9";

/** Single-line text control. */
export function Input({
  className,
  ...props
}: Readonly<React.ComponentProps<"input">>): React.JSX.Element {
  return (
    <input
      data-slot="input"
      {...props}
      {...useFieldControl(props)}
      className={cn(CONTROL_CLASS, LINE_CLASS, className)}
    />
  );
}

/** Multi-line text control. */
export function Textarea({
  className,
  ...props
}: Readonly<React.ComponentProps<"textarea">>): React.JSX.Element {
  return (
    <textarea
      data-slot="textarea"
      {...props}
      {...useFieldControl(props)}
      className={cn(CONTROL_CLASS, "min-h-20 resize-y py-2", className)}
    />
  );
}

/** Native list control: phones open their own picker for it. */
export function Select({
  className,
  ...props
}: Readonly<React.ComponentProps<"select">>): React.JSX.Element {
  return (
    <select
      data-slot="select"
      {...props}
      {...useFieldControl(props)}
      className={cn(CONTROL_CLASS, LINE_CLASS, "select-chevron pr-10", className)}
    />
  );
}

/** Native checkbox; the label around it carries the touch area. */
export function Checkbox({
  className,
  ...props
}: Readonly<Omit<React.ComponentProps<"input">, "type">>): React.JSX.Element {
  return (
    <input
      data-slot="checkbox"
      {...props}
      type="checkbox"
      {...useFieldControl(props)}
      className={cn("size-4 shrink-0 accent-brand-accent", className)}
    />
  );
}

/** On/off control; its touch area is 44px tall while the track stays compact. */
export function Switch({
  className,
  ...props
}: Readonly<React.ComponentProps<typeof SwitchPrimitive.Root>>): React.JSX.Element {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-input bg-card p-0.5 transition-colors before:absolute before:-inset-x-1.5 before:-inset-y-3.5 disabled:cursor-not-allowed disabled:opacity-(--opacity-disabled) data-[state=checked]:border-brand-accent data-[state=checked]:bg-brand-accent",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block size-3 rounded-full bg-input transition-transform data-[state=checked]:translate-x-4 data-[state=checked]:bg-card motion-reduce:transition-none" />
    </SwitchPrimitive.Root>
  );
}
