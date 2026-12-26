"use client";

import { type RefObject, useEffect } from "react";

import { pressedInTextField, recordArrows } from "./week-column-nav";

/**
 * The week page answers keys pressed on a column's own controls: the bare
 * arrows walk the column. A row is not focusable — every key starts in a
 * button — so the page listens on the window and first asks which list the
 * key was pressed inside of.
 */
export function useColumnKeys(list: RefObject<HTMLOListElement | null>, quiet: boolean): void {
  useEffect(() => {
    if (!quiet) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target;
      if (!(target instanceof Element) || !list.current?.contains(target)) return;
      if (pressedInTextField(event)) return;
      recordArrows(event);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [list, quiet]);
}
