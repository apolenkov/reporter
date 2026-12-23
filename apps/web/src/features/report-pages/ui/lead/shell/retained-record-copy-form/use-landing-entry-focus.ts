import { useEffect } from "react";

import { useHydratedClient } from "../../../../../../shared/hooks/browser/use-hydrated-client";
import { revealAndFocus } from "../../../../../../shared/ui/feedback/reveal-and-focus";

// This-week entry lines carry `add:<unit>`; Next-week lines end in `:next`.
const THIS_WEEK_ENTRY_SELECTOR =
  'textarea[data-overview-focus^="add:"]:not([data-overview-focus$=":next"]):not([readonly])';

// One landing per document load: a period switch or a client navigation back
// to the report remounts the overview but is not a landing.
const landing = { done: false };

export function resetLandingEntryFocus(): void {
  landing.done = false;
}

// A jump to another target owns the focus: the landing must not take it afterwards.
export function skipLandingEntryFocus(): void {
  landing.done = true;
}

/**
 * On the first ready overview of a page load, put the Reporter's caret in the
 * first This week entry line, or on the page heading when the report offers no
 * entry line. Focus the user already placed anywhere (the skip link target
 * included) is left alone.
 */
export function useLandingEntryFocus(ready: boolean): void {
  // The form is inert until hydration ends, and a browser ignores focus inside it.
  const hydrated = useHydratedClient();
  useEffect(() => {
    if (landing.done || !ready || !hydrated) return;
    landing.done = true;
    const active = document.activeElement;
    if (active !== null && active !== document.body) return;
    const entry = document.querySelector<HTMLTextAreaElement>(THIS_WEEK_ENTRY_SELECTOR);
    if (entry) {
      revealAndFocus(entry, {
        focusOptions: { preventScroll: true },
        scrollOptions: { block: "center" },
      });
      return;
    }
    document.querySelector<HTMLElement>("[data-report-heading]")?.focus({ preventScroll: true });
  }, [ready, hydrated]);
}
