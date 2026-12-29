"use client";

import { cn } from "@weeklyreport/ui/lib/utils";
import { Tooltip as TooltipPrimitive } from "radix-ui";
import type * as React from "react";

/** Supplies shared delay configuration to descendant tooltips. */
function TooltipProvider({
  delayDuration = 0,
  ...props
}: Readonly<React.ComponentProps<typeof TooltipPrimitive.Provider>>): React.JSX.Element {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      {...props}
    />
  );
}

/** Coordinates one tooltip trigger with its content panel. */
function Tooltip({
  ...props
}: Readonly<React.ComponentProps<typeof TooltipPrimitive.Root>>): React.JSX.Element {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />;
}

/** Element that shows the tooltip on hover/focus. */
function TooltipTrigger({
  ...props
}: Readonly<React.ComponentProps<typeof TooltipPrimitive.Trigger>>): React.JSX.Element {
  return <TooltipPrimitive.Trigger {...props} />;
}

type TooltipContentProps = React.ComponentProps<typeof TooltipPrimitive.Content> & {
  /** Hides the default arrow for a consumer-provided tooltip surface. */
  readonly hideArrow?: boolean;
  readonly portalContainer?: HTMLElement | null;
};

/** Positioned tooltip panel. */
function TooltipContent({
  className,
  sideOffset = 0,
  hideArrow = false,
  portalContainer,
  children,
  ...props
}: Readonly<TooltipContentProps>): React.JSX.Element {
  return (
    <TooltipPrimitive.Portal container={portalContainer ?? null}>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn(
          "z-(--layer-tooltip) w-fit origin-(--radix-tooltip-content-transform-origin) rounded-md bg-tooltip px-3 py-1.5 text-compact text-balance text-tooltip-foreground animate-layer-in",
          className,
        )}
        {...props}
      >
        {children}
        {hideArrow ? null : (
          <TooltipPrimitive.Arrow className="z-(--layer-tooltip) size-2.5 translate-y-[calc(-50%_-_0.125rem)] rotate-45 rounded-[0.125rem] bg-tooltip fill-tooltip" />
        )}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
}

export { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger };
