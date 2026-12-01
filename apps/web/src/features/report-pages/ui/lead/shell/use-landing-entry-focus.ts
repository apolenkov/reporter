import { useEffect, useRef } from "react";

import { revealAndFocus } from "../../../../../shared/ui/feedback/reveal-and-focus";

// This-week entry lines carry `add:<unit>`; Next-week lines end in `:next`.
const THIS_WEEK_ENTRY_SELECTOR =
  'textarea[data-overview-focus^="add:"]:not([data-overview-focus$=":next"]):not([readonly])';

function nothingHoldsFocus(): boolean {
  const active = document.activeElement;
  return (
    active === null || active === document.body || active.id === "main-content"
  );
}

/**
 * Put the Reporter's caret in the first This week entry line once, when an
 * editable overview first renders. A read-only report renders no entry line,
 * and focus the user already placed somewhere else is left alone.
 */
export function useLandingEntryFocus(editable: boolean): void {
  const settled = useRef(false);
  useEffect(() => {
    if (settled.current || !editable) return;
    settled.current = true;
    if (!nothingHoldsFocus()) return;
    const entry = document.querySelector<HTMLTextAreaElement>(
      THIS_WEEK_ENTRY_SELECTOR,
    );
    revealAndFocus(entry, {
      focusOptions: { preventScroll: true },
      scrollOptions: { block: "center" },
    });
  }, [editable]);
}
