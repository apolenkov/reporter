"use client";

import { cn } from "@weeklyreport/ui/lib/utils";
import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui";
import type * as React from "react";

const CONTENT_SURFACE =
  "z-(--layer-menu) min-w-(--dropdown-menu-min-width) origin-(--radix-dropdown-menu-content-transform-origin) rounded-md border border-border bg-popover p-1 text-popover-foreground animate-layer-in";
const DROPDOWN_SIDE_OFFSET_PX = 4;

/** Owns open state for a dropdown trigger and content panel. */
function DropdownMenu({
  ...props
}: Readonly<React.ComponentProps<typeof DropdownMenuPrimitive.Root>>): React.JSX.Element {
  return <DropdownMenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

/** Control that opens the dropdown menu. */
function DropdownMenuTrigger({
  ...props
}: Readonly<React.ComponentProps<typeof DropdownMenuPrimitive.Trigger>>): React.JSX.Element {
  return <DropdownMenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

/** Positioned dropdown panel with a small trigger-edge offset. */
function DropdownMenuContent({
  portalContainer,
  className,
  sideOffset = DROPDOWN_SIDE_OFFSET_PX,
  ...props
}: Readonly<
  React.ComponentProps<typeof DropdownMenuPrimitive.Content> & {
    readonly portalContainer?: HTMLElement | null;
  }
>): React.JSX.Element {
  return (
    <DropdownMenuPrimitive.Portal container={portalContainer ?? null}>
      <DropdownMenuPrimitive.Content
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        className={cn(
          CONTENT_SURFACE,
          "max-h-(--radix-dropdown-menu-content-available-height) overflow-x-hidden overflow-y-auto shadow-md",
          className,
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

export { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger };

export { DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "./dropdown-menu-items";
