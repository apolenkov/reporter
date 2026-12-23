"use client";
import type { RefObject } from "react";
import { useEffect, useRef } from "react";

// Disabling the focused action drops focus to <body>, which the Radix trap does
// not reclaim; park it on the panel so the keyboard stays inside. A focused
// control that is still enabled keeps focus.
export function usePendingFocusPark(
  isPending: boolean,
  callerRef?: RefObject<HTMLDivElement | null>,
): RefObject<HTMLDivElement | null> {
  const ownRef = useRef<HTMLDivElement>(null);
  const panelRef = callerRef ?? ownRef;
  useEffect(() => {
    const panel = panelRef.current;
    if (!isPending || !panel) return;
    const active = document.activeElement;
    const lost = !active || !panel.contains(active) || active.matches(":disabled");
    if (lost) panel.focus();
  }, [isPending, panelRef]);
  return panelRef;
}
