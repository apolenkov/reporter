"use client";

import { useEffect, useState } from "react";
import { flushSync } from "react-dom";

// Paper has no control to open or page through anything, so what only paper
// needs is rendered between these two events, before the browser takes the page.
export function usePrinting(): boolean {
  const [printing, setPrinting] = useState(false);
  useEffect(() => {
    const onBeforePrint = () => {
      flushSync(() => {
        setPrinting(true);
      });
    };
    const onAfterPrint = () => {
      setPrinting(false);
    };
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
    };
  }, []);
  return printing;
}
