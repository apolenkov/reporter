import { useEffect } from "react";

import { readPosition, rememberPosition } from "./reader-storage";

/** Next resets cached routes in a parent layout effect. Restore and subscribe afterwards. */
export function useReaderScroll(report: string | null): void {
  useEffect(() => {
    if (report === null) return;
    const key = `${report}:scroll`;
    const saved = Number(readPosition(key));
    const top = Number.isFinite(saved) && saved > 0 ? saved : 0;
    if (!window.location.hash && window.scrollY !== top) window.scrollTo(0, top);
    const save = () => {
      rememberPosition(key, String(window.scrollY));
    };
    window.addEventListener("scroll", save, { passive: true });
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("scroll", save);
      window.removeEventListener("pagehide", save);
    };
  }, [report]);
}
