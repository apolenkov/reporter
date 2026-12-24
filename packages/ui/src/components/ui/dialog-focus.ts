"use client";

import type { Dialog as DialogPrimitive } from "radix-ui";
import * as React from "react";

type DialogContentProps = React.ComponentProps<typeof DialogPrimitive.Content>;
type DialogAutoFocusEvent = Parameters<NonNullable<DialogContentProps["onOpenAutoFocus"]>>[0];

interface DialogFocusOptions {
  readonly initialFocusRef?: React.RefObject<HTMLElement | null> | undefined;
  readonly restoreFocusRef?: React.RefObject<HTMLElement | null> | undefined;
  readonly restoreFocusFallbackRef?: React.RefObject<HTMLElement | null> | undefined;
  readonly onOpenAutoFocus?: ((event: DialogAutoFocusEvent) => void) | undefined;
  readonly onCloseAutoFocus?: ((event: DialogAutoFocusEvent) => void) | undefined;
}

const focusedElement = (): HTMLElement | null =>
  document.activeElement instanceof HTMLElement ? document.activeElement : null;

// A panel that replaced another one, with the opener it took over from it.
const inheritedOpeners = new WeakMap<Element, HTMLElement>();

/** `<body>` holds focus only when its real owner is gone, so it is no opener. */
const firstUsable = (
  candidates: readonly (HTMLElement | null | undefined)[],
): HTMLElement | undefined =>
  candidates.find(
    (candidate) => candidate?.isConnected && candidate !== candidate.ownerDocument.body,
  ) ?? undefined;

interface DialogFocusHandlers {
  onOpenAutoFocus: (event: DialogAutoFocusEvent) => void;
  onCloseAutoFocus: (event: DialogAutoFocusEvent) => void;
}

type RestoreTargets = Pick<DialogFocusOptions, "restoreFocusRef" | "restoreFocusFallbackRef"> & {
  readonly previousFocusRef: React.RefObject<HTMLElement | null>;
};

function focusInitialTarget(
  event: DialogAutoFocusEvent,
  initialFocusRef: DialogFocusOptions["initialFocusRef"],
): void {
  if (event.defaultPrevented || !initialFocusRef?.current) return;
  event.preventDefault();
  initialFocusRef.current.focus();
}

const openerInheritedBy = (panel: EventTarget | null): HTMLElement | undefined =>
  panel instanceof Element ? inheritedOpeners.get(panel) : undefined;

/** Focuses the opener, or leaves it to the dialog that already took this one's place. */
function focusOrHandOver(opener: HTMLElement): void {
  // Another dialog already took this one's place: focus stays in it, and it
  // returns focus to this opener when it closes in turn.
  const successor = focusedElement()?.closest('[data-slot="dialog-content"]');
  if (successor && !successor.contains(opener)) inheritedOpeners.set(successor, opener);
  else opener.focus();
}

function restoreOpenerFocus(
  event: DialogAutoFocusEvent,
  { restoreFocusRef, previousFocusRef, restoreFocusFallbackRef }: RestoreTargets,
): void {
  if (event.defaultPrevented) return;
  // A trigger can be gone by the time the dialog closes (its row was
  // removed): fall back to the opener, then to the caller's container. With
  // no container left, focus stays where it is instead of inventing a target.
  const target = firstUsable([
    restoreFocusRef?.current,
    previousFocusRef.current,
    openerInheritedBy(event.currentTarget),
    restoreFocusFallbackRef?.current,
  ]);
  if (!target) return;
  event.preventDefault();
  focusOrHandOver(target);
}

/** Composes caller focus handlers with dialog initial and restore targets. */
export function useDialogFocus({
  initialFocusRef,
  restoreFocusRef,
  restoreFocusFallbackRef,
  onOpenAutoFocus,
  onCloseAutoFocus,
}: DialogFocusOptions): DialogFocusHandlers {
  const previousFocusRef = React.useRef<HTMLElement | null>(null);

  function handleOpenAutoFocus(event: DialogAutoFocusEvent) {
    previousFocusRef.current = focusedElement();
    onOpenAutoFocus?.(event);
    focusInitialTarget(event, initialFocusRef);
  }

  function handleCloseAutoFocus(event: DialogAutoFocusEvent) {
    onCloseAutoFocus?.(event);
    restoreOpenerFocus(event, { restoreFocusRef, previousFocusRef, restoreFocusFallbackRef });
  }

  return {
    onOpenAutoFocus: handleOpenAutoFocus,
    onCloseAutoFocus: handleCloseAutoFocus,
  };
}
