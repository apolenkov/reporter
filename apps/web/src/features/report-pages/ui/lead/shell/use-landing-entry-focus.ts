import { useEffect } from "react";

import { revealAndFocus } from "../../../../../shared/ui/feedback/reveal-and-focus";

// This-week entry lines carry `add:<unit>`; Next-week lines end in `:next`.
const THIS_WEEK_ENTRY_SELECTOR =
  'textarea[data-overview-focus^="add:"]:not([data-overview-focus$=":next"]):not([readonly])';

// One landing per document load: a period switch or a client navigation back
// to the report remounts the overview but is not a landing.
const landing = { done: false };

export function resetLandingEntryFocus(): void {
  landing.done = false;
}

/**
 * On the first ready overview of a page load, put the Reporter's caret in the
 * first This week entry line, or on the page heading when the report offers no
 * entry line. Focus the user already placed anywhere (the skip link target
 * included) is left alone.
 */
export function useLandingEntryFocus(ready: boolean): void {
  useEffect(() => {
    if (landing.done || !ready) return;
    landing.done = true;
    const active = document.activeElement;
    if (active !== null && active !== document.body) return;
    const entry = document.querySelector<HTMLTextAreaElement>(
      THIS_WEEK_ENTRY_SELECTOR,
    );
    if (entry) {
      revealAndFocus(entry, {
        focusOptions: { preventScroll: true },
        scrollOptions: { block: "center" },
      });
      return;
    }
    document
      .querySelector<HTMLElement>("[data-report-heading]")
      ?.focus({ preventScroll: true });
  }, [ready]);
}
