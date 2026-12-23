"use client";

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@weeklyreport/ui/components/ui/dialog";
import { cn } from "@weeklyreport/ui/lib/utils";
import { type ComponentProps, type JSX, type ReactNode, type RefObject, useState } from "react";

import { usePortalTarget } from "./document-body-portal";
import { usePendingFocusPark } from "./use-pending-focus-park/use-pending-focus-park";

type DialogContentProps = ComponentProps<typeof DialogContent>;

interface FormDialogProps {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly size?: DialogContentProps["size"] | "xl";
  /** A save is running: the fields are locked and nothing dismisses the window. */
  readonly pending?: boolean | undefined;
  readonly surfaceRef?: RefObject<HTMLDivElement | null> | undefined;
  readonly overlayTestId?: string | undefined;
  /** Cancel, Escape, the backdrop and the close button all end here. */
  readonly onRequestClose: () => void;
  /** Cmd/Ctrl+Enter from any field. */
  readonly onSubmitShortcut?: (() => void) | undefined;
  readonly footer: ReactNode;
  readonly children: ReactNode;
}

const focusedElement = (): HTMLElement | null =>
  typeof document !== "undefined" && document.activeElement instanceof HTMLElement
    ? document.activeElement
    : null;

/**
 * Shared editor window. Mount it to open it and unmount it to close it. The
 * body scrolls between the title and the actions; when large text or a short
 * screen leaves the body no room, the whole panel scrolls under the actions.
 */
export function FormDialog({
  title,
  description,
  size = "md",
  pending = false,
  surfaceRef,
  overlayTestId,
  onRequestClose,
  onSubmitShortcut,
  footer,
  children,
}: FormDialogProps): JSX.Element | null {
  const portalTarget = usePortalTarget();
  const panelRef = usePendingFocusPark(pending, surfaceRef);
  // A field that focuses itself on mount runs before the dialog looks for its
  // opener, so the opener is read during the first render.
  const [openerRef] = useState(() => ({ current: focusedElement() }));
  // The fullscreen root is not resolved yet: portaling to body would escape it.
  if (portalTarget === null) return null;

  return (
    <Dialog open onOpenChange={(open) => !open && onRequestClose()}>
      <DialogContent
        ref={panelRef}
        size={size === "xl" ? "lg" : size}
        className={cn(
          "scroll-pb-24 overflow-y-auto overscroll-contain",
          size === "xl" && "sm:max-w-3xl",
        )}
        pending={pending}
        overlayTestId={overlayTestId}
        portalContainer={portalTarget}
        restoreFocusRef={openerRef}
        {...(description === undefined && { "aria-describedby": undefined })}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
          if (pending || !onSubmitShortcut) return;
          event.preventDefault();
          onSubmitShortcut();
        }}
      >
        <fieldset disabled={pending} className="contents">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description === undefined ? null : (
              <DialogDescription>{description}</DialogDescription>
            )}
          </DialogHeader>
          <DialogBody className="min-h-32">{children}</DialogBody>
          <div className="sticky bottom-0 shrink-0 bg-popover">{footer}</div>
        </fieldset>
      </DialogContent>
    </Dialog>
  );
}
