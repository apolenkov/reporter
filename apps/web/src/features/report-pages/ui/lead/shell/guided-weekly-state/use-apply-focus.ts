"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

import type { CarryApplyResult } from "../guided-weekly-flow/guided-weekly-actions";

interface ApplyResultFocus {
  readonly listRef: RefObject<HTMLUListElement | null>;
  readonly summaryRef: RefObject<HTMLDivElement | null>;
  readonly apply: () => Promise<void>;
}

export function useApplyFocus(pendingCount: number): RefObject<HTMLButtonElement | null> {
  const applyRef = useRef<HTMLButtonElement | null>(null);
  const shouldFocus = useRef(pendingCount > 0);
  useEffect(() => {
    if (shouldFocus.current) applyRef.current?.focus();
  }, []);
  return applyRef;
}

// Applying disables the button that had focus, so focus moves to the result: the
// summary after a save, or the first reason field that stopped it. It waits for
// the render that enables the field again.
export function useApplyResultFocus(onApply: () => Promise<CarryApplyResult>): ApplyResultFocus {
  const listRef = useRef<HTMLUListElement | null>(null);
  const summaryRef = useRef<HTMLDivElement | null>(null);
  const [result, setResult] = useState<CarryApplyResult | null>(null);
  useEffect(() => {
    if (result?.status === "saved") summaryRef.current?.focus();
    if (result?.status !== "missing-reason") return;
    const fields = listRef.current?.querySelectorAll<HTMLElement>("[data-pause-reason]") ?? [];
    Array.from(fields)
      .find((field) => field.dataset.pauseReason === result.stableId)
      ?.focus();
  }, [result]);
  const apply = async () => {
    setResult(await onApply());
  };
  return { listRef, summaryRef, apply };
}
