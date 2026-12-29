"use client";

import { type JSX, type ReactNode, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const SLOT_ID = "app-header-page-title";
const subscribe = () => () => undefined;

/** The place of the page title in the phone header. While it is filled, the brand steps aside. */
export function HeaderPageTitleSlot(): JSX.Element {
  return <div id={SLOT_ID} className="app-header-page-title" />;
}

/** Puts a page title into the application header, so a phone spends one row on both. */
export function HeaderPageTitle({ children }: { readonly children: ReactNode }): ReactNode {
  const slot = useSyncExternalStore(
    subscribe,
    () => document.getElementById(SLOT_ID),
    () => null,
  );
  // A page without the application header keeps its title in place.
  return slot ? createPortal(children, slot) : children;
}
