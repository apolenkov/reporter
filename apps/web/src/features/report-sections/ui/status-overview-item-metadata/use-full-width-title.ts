import { type RefObject, useLayoutEffect, useState } from "react";

/** Keep the controls before a full-row title in both DOM and keyboard order. */
export function useFullWidthTitle(trigger: RefObject<HTMLButtonElement | null>): boolean {
  const [below, setBelow] = useState(false);
  useLayoutEffect(() => {
    // The inline editor temporarily replaces the title. The row stays mounted.
    const row = trigger.current?.parentElement;
    if (!row) return;
    const measure = () => {
      const title = trigger.current;
      if (title) setBelow(getComputedStyle(title).flexBasis === "100%");
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => {
      observer.disconnect();
    };
  }, [trigger]);
  return below;
}
