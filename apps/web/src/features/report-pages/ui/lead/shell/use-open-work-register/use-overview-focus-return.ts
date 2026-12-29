import { useEffect, useEffectEvent, useRef } from "react";

function hasVisibleAncestors(element: HTMLElement): boolean {
  const style = getComputedStyle(element);
  if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse")
    return false;
  const parent = element.parentElement;
  return parent === null || hasVisibleAncestors(parent);
}

function insideClosedDisclosure(element: HTMLElement): boolean {
  const parent = element.parentElement;
  if (parent === null) return false;
  if (
    parent.tagName === "DETAILS" &&
    element.tagName !== "SUMMARY" &&
    !(parent as HTMLDetailsElement).open
  )
    return true;
  return insideClosedDisclosure(parent);
}

type FocusControl = HTMLButtonElement | HTMLTextAreaElement;

function isVisibleAction(button: FocusControl): boolean {
  return (
    !button.disabled &&
    !button.closest("[hidden], [inert]") &&
    !insideClosedDisclosure(button) &&
    hasVisibleAncestors(button)
  );
}

function findFocusTarget(buttons: readonly FocusControl[], key: string | null) {
  if (key === null) return undefined;
  return buttons.find((element) => element.dataset.overviewFocus === key);
}

// The item a plain create save just confirmed. Its controls are keyed
// `<action>:<week>:<stableId>`, so the week suffix excludes Previous copies.
export interface OverviewCreatedFocus {
  readonly identity: string;
  readonly week: "current" | "next";
}

function findCreatedControl(buttons: readonly FocusControl[], created: OverviewCreatedFocus) {
  const suffix = `:${created.week}:${created.identity}`;
  return buttons.find((element) => element.dataset.overviewFocus?.endsWith(suffix));
}

interface FocusOrigin {
  readonly key: string | null;
  readonly fallback: string | null;
  readonly created: OverviewCreatedFocus | null;
}

function findOrigin(buttons: readonly FocusControl[], { key, fallback, created }: FocusOrigin) {
  // After a create save the opener key ends in a week, not an item identity,
  // so the lineage match would pick another unit's Add: exact opener only.
  const lineageIdentity = created === null ? key?.slice(key.lastIndexOf(":") + 1) : undefined;
  return (
    findFocusTarget(buttons, key) ??
    findFocusTarget(buttons, fallback) ??
    (lineageIdentity === undefined
      ? undefined
      : buttons.find((button) => button.dataset.overviewFocus?.endsWith(`:${lineageIdentity}`)))
  );
}

function revealCreated(control: FocusControl): void {
  control.focus({ preventScroll: true });
  (control.closest<HTMLElement>("[data-overview-item-preview]") ?? control).scrollIntoView({
    block: "nearest",
  });
}

// A field the lead has already moved to keeps the cursor: a save that finishes
// late must not pull it back to where the saved text was typed.
function isTypingElsewhere(key: string | null): boolean {
  const active = document.activeElement;
  return (
    (active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement) &&
    active.dataset.overviewFocus !== (key ?? undefined)
  );
}

function returnFocus(from: FocusOrigin): void {
  if (isTypingElsewhere(from.key)) return;
  const buttons = [...document.querySelectorAll<FocusControl>("[data-overview-focus]")].filter(
    isVisibleAction,
  );
  const createdControl =
    from.created === null ? undefined : findCreatedControl(buttons, from.created);
  const origin = findOrigin(buttons, from);
  if (createdControl) {
    revealCreated(createdControl);
    return;
  }
  const destination =
    origin ?? document.querySelector<HTMLElement>("[data-overview-focus-heading]");
  if (!destination) return;
  // Returning from the dialog is not a new keyboard visit to the trigger.
  destination.dataset.restoringFocus = "";
  try {
    destination.focus();
  } finally {
    delete destination.dataset.restoringFocus;
  }
}

function readOpenerKeys(explicitOriginKey?: string): Pick<FocusOrigin, "key" | "fallback"> {
  const origin = document.activeElement;
  return {
    key:
      explicitOriginKey ??
      (origin instanceof HTMLElement ? (origin.dataset.overviewFocus ?? null) : null),
    fallback:
      explicitOriginKey === undefined && origin instanceof HTMLElement
        ? (origin.dataset.overviewFocusFallback ?? null)
        : null,
  };
}

// The caller owns both marks, so it also clears them.
interface OverviewFocusMarks {
  /** Reads and clears the item a create save just confirmed. */
  readonly takeCreated?: () => OverviewCreatedFocus | null;
  /** Reads and clears the wish to leave focus where it is. */
  readonly takeKeepOutside?: () => boolean;
}

export function useOverviewFocusReturn(
  open: boolean,
  { takeCreated, takeKeepOutside }: OverviewFocusMarks = {},
): (explicitOriginKey?: string) => void {
  const originKey = useRef<string | null>(null);
  const fallbackKey = useRef<string | null>(null);
  const previouslyOpen = useRef(false);
  const returnToOpener = useEffectEvent(() => {
    if (takeKeepOutside?.()) return;
    const key = originKey.current;
    const fallback = fallbackKey.current;
    const created = takeCreated?.() ?? null;
    // The keys stay: the next field may have opened, and set them, already.
    returnFocus({ key, fallback, created });
  });
  useEffect(() => {
    const closing = previouslyOpen.current && !open;
    previouslyOpen.current = open;
    if (closing) returnToOpener();
  }, [open]);
  return (explicitOriginKey?: string) => {
    const opener = readOpenerKeys(explicitOriginKey);
    originKey.current = opener.key;
    fallbackKey.current = opener.fallback;
  };
}
