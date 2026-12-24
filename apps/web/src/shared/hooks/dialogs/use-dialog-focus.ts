import { type RefObject, useEffect, useEffectEvent, useMemo } from "react";

const MODAL_SURFACE_SELECTOR =
  '[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]';

interface KeyboardOwner {
  readonly triggerRef: RefObject<HTMLElement | null>;
}

const keyboardOwnersByDocument = new WeakMap<Document, KeyboardOwner[]>();

function registerKeyboardOwner(ownerDocument: Document, owner: KeyboardOwner): () => void {
  const owners = keyboardOwnersByDocument.get(ownerDocument) ?? [];
  if (owners.length === 0) keyboardOwnersByDocument.set(ownerDocument, owners);
  owners.push(owner);

  return () => {
    const ownerIndex = owners.lastIndexOf(owner);
    if (ownerIndex !== -1) owners.splice(ownerIndex, 1);
    if (owners.length === 0) keyboardOwnersByDocument.delete(ownerDocument);
  };
}

function closestModalSurface(element: Element | null): HTMLElement | null {
  return element?.closest<HTMLElement>(MODAL_SURFACE_SELECTOR) ?? null;
}

// The last opened popup owns Escape; inside a modal window only its own popups count.
function isKeyboardEventOwner(
  ownerDocument: Document,
  owner: KeyboardOwner,
  event: KeyboardEvent,
): boolean {
  const owners = keyboardOwnersByDocument.get(ownerDocument) ?? [];
  const target = event.target instanceof Element ? event.target : ownerDocument.activeElement;
  const eventModal = closestModalSurface(target);
  if (!eventModal) return owners.at(-1) === owner;
  return (
    owners
      .filter((candidate) => closestModalSurface(candidate.triggerRef.current) === eventModal)
      .at(-1) === owner
  );
}

interface DialogFocusOptions {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly triggerRef: RefObject<HTMLElement | null>;
}

// Gives focus back to the trigger once the popup closes.
function useFocusRestore(open: boolean, triggerRef: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    return () => {
      trigger?.focus();
    };
  }, [open, triggerRef]);
}

// Escape and focus restore for a popup that is not modal: focus stays on the
// trigger while it is open. Modal windows use the shared Dialog instead.
export function useDialogFocus({ open, onClose, triggerRef }: DialogFocusOptions): void {
  const keyboardOwner = useMemo<KeyboardOwner>(() => ({ triggerRef }), [triggerRef]);
  const closePopup = useEffectEvent(onClose);

  useFocusRestore(open, triggerRef);

  useEffect(() => {
    if (!open) return;

    const ownerDocument = document;
    const unregisterKeyboardOwner = registerKeyboardOwner(ownerDocument, keyboardOwner);

    function handleKeyDown(event: KeyboardEvent): void {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (!isKeyboardEventOwner(ownerDocument, keyboardOwner, event)) return;
      event.preventDefault();
      closePopup();
    }

    ownerDocument.addEventListener("keydown", handleKeyDown);
    return () => {
      unregisterKeyboardOwner();
      ownerDocument.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, keyboardOwner]);
}
