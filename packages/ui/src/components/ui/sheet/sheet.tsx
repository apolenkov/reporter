"use client";

import { isOnNotice } from "@weeklyreport/ui/lib/notice";
import { useUiText } from "@weeklyreport/ui/lib/ui-text";
import { cn } from "@weeklyreport/ui/lib/utils";
import { XIcon } from "lucide-react";
import { Dialog as SheetPrimitive } from "radix-ui";
import type * as React from "react";

/** Owns open state shared by a side-sheet trigger and panel. */
function Sheet({
  ...props
}: Readonly<React.ComponentProps<typeof SheetPrimitive.Root>>): React.JSX.Element {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

/**
 * Control that opens the sheet.
 */
function SheetTrigger({
  ...props
}: Readonly<React.ComponentProps<typeof SheetPrimitive.Trigger>>): React.JSX.Element {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

/**
 * Portal for sheet overlay and content.
 */
function SheetPortal({ ...props }: Readonly<React.ComponentProps<typeof SheetPrimitive.Portal>>) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />;
}

/** Backdrop classes shared by the Radix overlay and the non-modal backdrop div. */
const SHEET_BACKDROP_CLASS = "fixed inset-0 z-(--layer-overlay) animate-overlay-in bg-overlay";

/**
 * Dimmed overlay behind sheet content.
 */
function SheetOverlay({
  className,
  ...props
}: Readonly<React.ComponentProps<typeof SheetPrimitive.Overlay>>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(SHEET_BACKDROP_CLASS, className)}
      {...props}
    />
  );
}

function SheetBackdrop({ nonModal }: { readonly nonModal: boolean }) {
  return nonModal ? (
    <div aria-hidden="true" data-slot="sheet-overlay" className={SHEET_BACKDROP_CLASS} />
  ) : (
    <SheetOverlay />
  );
}

const SHEET_SIDE_CLASS = {
  right:
    "inset-y-0 right-0 h-full w-3/4 border-l border-l-border [--sheet-enter-x:100%] sm:max-w-sm",
  left: "inset-y-0 left-0 h-full w-3/4 border-r border-r-border [--sheet-enter-x:-100%] sm:max-w-sm",
  top: "inset-x-0 top-0 h-auto border-b border-b-border [--sheet-enter-y:-100%]",
  bottom: "inset-x-0 bottom-0 h-auto border-t border-t-border [--sheet-enter-y:100%]",
} as const;

type SheetContentProps = React.ComponentProps<typeof SheetPrimitive.Content> & {
  side?: keyof typeof SHEET_SIDE_CLASS;
  showCloseButton?: boolean;
  /**
   * Paint the shared backdrop as a plain aria-hidden div instead of the Radix
   * overlay; for sheets kept non-modal so panels above the sheet take touches.
   */
  nonModalBackdrop?: boolean;
};

function SheetCloseButton(): React.JSX.Element {
  const text = useUiText();
  return (
    <SheetPrimitive.Close
      aria-label={text.close}
      className="absolute top-2 right-2 inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:-outline-offset-2 disabled:pointer-events-none"
    >
      <XIcon aria-hidden="true" className="size-5" />
    </SheetPrimitive.Close>
  );
}

/**
 * Side panel content; side prop picks edge.
 */
function SheetContent(input: Readonly<SheetContentProps>): React.JSX.Element {
  const { side = "right", showCloseButton = true, nonModalBackdrop = false, ...rest } = input;
  const { className, children, onInteractOutside, ...props } = rest;
  return (
    <SheetPortal>
      <SheetBackdrop nonModal={nonModalBackdrop} />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          "fixed z-(--layer-dialog) flex max-h-dvh flex-col gap-4 overflow-y-auto overscroll-contain bg-background shadow-lg animate-sheet-in",
          SHEET_SIDE_CLASS[side],
          className,
        )}
        onInteractOutside={(event) => {
          if (isOnNotice(event)) event.preventDefault();
          onInteractOutside?.(event);
        }}
        {...props}
      >
        {children}
        {showCloseButton && <SheetCloseButton />}
      </SheetPrimitive.Content>
    </SheetPortal>
  );
}

/**
 * Top layout slot for sheet title/actions.
 */
function SheetHeader({
  className,
  ...props
}: Readonly<React.ComponentProps<"div">>): React.JSX.Element {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1.5 p-4 pr-14", className)}
      {...props}
    />
  );
}

/**
 * Accessible title for the sheet.
 */
function SheetTitle({
  className,
  ...props
}: Readonly<React.ComponentProps<typeof SheetPrimitive.Title>>): React.JSX.Element {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("font-semibold text-foreground", className)}
      {...props}
    />
  );
}

/** Accessible supporting text associated with the sheet panel. */
function SheetDescription({
  className,
  ...props
}: Readonly<React.ComponentProps<typeof SheetPrimitive.Description>>): React.JSX.Element {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger };
