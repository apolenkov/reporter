"use client";

import { isOnNotice } from "@weeklyreport/ui/lib/notice";
import { useUiText } from "@weeklyreport/ui/lib/ui-text";
import { cn } from "@weeklyreport/ui/lib/utils";
import { XIcon } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import type * as React from "react";

import { useDialogFocus } from "./dialog-focus";

/** Owns open state shared by a dialog trigger and content panel. */
function Dialog({
  ...props
}: Readonly<React.ComponentProps<typeof DialogPrimitive.Root>>): React.JSX.Element {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />;
}

/** Mounts dialog surfaces outside ancestor stacking and overflow contexts. */
function DialogPortal({ ...props }: Readonly<React.ComponentProps<typeof DialogPrimitive.Portal>>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />;
}

type DialogOverlayProps = React.ComponentProps<typeof DialogPrimitive.Overlay> & {
  readonly testId?: string | undefined;
};

/** Full-screen dimming overlay; it shares the dialog layer, so it also covers an outer dialog. */
function DialogOverlay({ className, testId, ...props }: Readonly<DialogOverlayProps>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      data-testid={testId}
      // A press must not focus a focusable page ancestor such as <main>: a
      // question opened by that press would return focus there on close.
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      className={cn("fixed inset-0 z-(--layer-dialog) animate-overlay-in bg-overlay", className)}
      {...props}
    />
  );
}

const DIALOG_SIZE_CLASS = { sm: "sm:max-w-md", md: "sm:max-w-lg", lg: "sm:max-w-2xl" } as const;

type PanelAttributes = React.ComponentProps<typeof DialogPrimitive.Content>;

type DialogContentProps = PanelAttributes & {
  readonly size?: keyof typeof DIALOG_SIZE_CLASS | undefined;
  /** An action is running: Escape, the backdrop and the close button do nothing. */
  readonly pending?: boolean | undefined;
  readonly showCloseButton?: boolean | undefined;
  readonly overlayTestId?: string | undefined;
  readonly initialFocusRef?: React.RefObject<HTMLElement | null> | undefined;
  readonly restoreFocusRef?: React.RefObject<HTMLElement | null> | undefined;
  readonly restoreFocusFallbackRef?: React.RefObject<HTMLElement | null> | undefined;
  readonly portalContainer?: HTMLElement | null | undefined;
};

type FocusPanelOptions = PanelAttributes &
  Pick<DialogContentProps, "initialFocusRef" | "restoreFocusRef" | "restoreFocusFallbackRef">;

/** Swaps the focus targets and callbacks for the panel handlers that honour them. */
function useFocusPanelProps({
  initialFocusRef,
  restoreFocusRef,
  restoreFocusFallbackRef,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: Readonly<FocusPanelOptions>): PanelAttributes {
  const focus = useDialogFocus({
    initialFocusRef,
    restoreFocusRef,
    restoreFocusFallbackRef,
    onOpenAutoFocus,
    onCloseAutoFocus,
  });
  return { ...focus, ...props };
}

type DialogPanelOptions = Omit<
  DialogContentProps,
  "pending" | "showCloseButton" | "overlayTestId" | "portalContainer"
> & { readonly pending: boolean };

/** Panel attributes: size, focus moves and refused dismissals; the caller's own attributes win. */
function useDialogPanelProps({
  className,
  size = "md",
  pending,
  onEscapeKeyDown,
  onInteractOutside,
  ...props
}: Readonly<DialogPanelOptions>): PanelAttributes {
  const focusProps = useFocusPanelProps(props);
  return {
    "aria-modal": "true",
    "aria-busy": pending || undefined,
    className: cn(
      "fixed top-1/2 left-1/2 z-(--layer-dialog) flex max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-lg border border-border bg-popover text-popover-foreground shadow-xl outline-none animate-layer-in",
      DIALOG_SIZE_CLASS[size],
      className,
    ),
    onEscapeKeyDown: (event) => {
      if (pending) event.preventDefault();
      onEscapeKeyDown?.(event);
    },
    onInteractOutside: (event) => {
      if (pending || isOnNotice(event)) event.preventDefault();
      onInteractOutside?.(event);
    },
    ...focusProps,
  };
}

function DialogCloseButton({ disabled }: { readonly disabled: boolean }): React.JSX.Element {
  const text = useUiText();
  return (
    <DialogPrimitive.Close
      data-slot="dialog-close"
      disabled={disabled}
      aria-label={text.close}
      className="absolute top-2 right-2 inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:-outline-offset-2 disabled:pointer-events-none disabled:opacity-(--opacity-disabled)"
    >
      <XIcon aria-hidden="true" className="size-5" />
    </DialogPrimitive.Close>
  );
}

/**
 * Dialog panel that never outgrows the screen: DialogBody scrolls between
 * DialogHeader and DialogFooter, so the actions stay in view.
 */
function DialogContent({
  children,
  pending = false,
  showCloseButton = true,
  overlayTestId,
  portalContainer,
  ...options
}: Readonly<DialogContentProps>): React.JSX.Element {
  const panelProps = useDialogPanelProps({ ...options, pending });
  return (
    <DialogPortal data-slot="dialog-portal" container={portalContainer}>
      <DialogOverlay testId={overlayTestId} />
      <DialogPrimitive.Content data-slot="dialog-content" {...panelProps}>
        {children}
        {/* Last in the DOM, so opening the dialog focuses its first field. */}
        {showCloseButton && <DialogCloseButton disabled={pending} />}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

/** Top slot for the title and description; pr-13 is the exact width of the close button (right-2 + size-11). */
function DialogHeader({
  className,
  ...props
}: Readonly<React.ComponentProps<"div">>): React.JSX.Element {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex shrink-0 flex-col gap-1 px-6 pt-5 pr-13 pb-3", className)}
      {...props}
    />
  );
}

/** Scrolling middle slot; its padding keeps focus outlines from being cut. */
function DialogBody({
  className,
  ...props
}: Readonly<React.ComponentProps<"div">>): React.JSX.Element {
  return (
    <div
      data-slot="dialog-body"
      className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-2", className)}
      {...props}
    />
  );
}

/** Bottom slot for actions; it does not scroll away. */
function DialogFooter({
  className,
  ...props
}: Readonly<React.ComponentProps<"div">>): React.JSX.Element {
  return (
    <div
      data-slot="dialog-footer"
      className={cn("flex shrink-0 flex-wrap justify-end gap-3 px-6 pt-3 pb-5", className)}
      {...props}
    />
  );
}

/** Accessible heading for its associated dialog. */
function DialogTitle({
  className,
  ...props
}: Readonly<React.ComponentProps<typeof DialogPrimitive.Title>>): React.JSX.Element {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn(
        "hyphens-auto break-words text-lg leading-snug font-semibold text-foreground",
        className,
      )}
      {...props}
    />
  );
}

/** Accessible supporting description for its associated dialog. */
function DialogDescription({
  className,
  ...props
}: Readonly<React.ComponentProps<typeof DialogPrimitive.Description>>): React.JSX.Element {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
};
