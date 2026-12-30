"use client";

import { useSyncExternalStore } from "react";

// The phone bar, the tabs and the styles switch at the same width. Paper keeps the wide layout.
const PHONE_QUERY = "screen and (width < 48rem)";

function phoneMedia(): MediaQueryList | null {
  return typeof window.matchMedia === "function" ? window.matchMedia(PHONE_QUERY) : null;
}

function subscribe(change: () => void): () => void {
  const media = phoneMedia();
  if (!media) return () => undefined;
  media.addEventListener("change", change);
  return () => {
    media.removeEventListener("change", change);
  };
}

/** A phone gets its own leaves; data, rights and saving stay the same. The server renders the wide layout. */
export function usePhone(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => phoneMedia()?.matches ?? false,
    () => false,
  );
}
