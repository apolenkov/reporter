"use client";

import { useSyncExternalStore } from "react";

import { detectMac } from "../../lib/keyboard/shortcut-registry";

const subscribe = () => () => undefined;

// The server snapshot is false so hydration matches; the client then reads the
// real platform once without a state update inside an effect.
export function useIsMac(): boolean {
  return useSyncExternalStore(subscribe, detectMac, () => false);
}
