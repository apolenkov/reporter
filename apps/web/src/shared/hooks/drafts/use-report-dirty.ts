"use client";

import { useEffect, useRef } from "react";

// Reports whether a mounted form has unsaved input to its parent guard.
export function useReportDirty(dirty: boolean, onDirtyChange?: (dirty: boolean) => void): void {
  const reportRef = useRef(onDirtyChange);
  useEffect(() => {
    reportRef.current = onDirtyChange;
  });
  useEffect(() => {
    reportRef.current?.(dirty);
  }, [dirty]);
  useEffect(() => () => reportRef.current?.(false), []);
}
