"use client";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useDismissOnOutsidePointer } from "../../../../shared/hooks/browser/use-dismiss-on-outside-pointer";
import type { AnchoredPanelCoordinates } from "../../model/use-anchored-panel-position";
import {
  rightAlignedClampedPosition,
  useAnchoredPanelPosition,
} from "../../model/use-anchored-panel-position";

const PANEL_WIDTH_PX = 340;

const fillPanelPosition = (rect: DOMRect) =>
  rightAlignedClampedPosition(rect, window.innerWidth, {
    preferredWidth: PANEL_WIDTH_PX,
    viewportHeight: window.innerHeight,
  });

// The list closes first: whatever holds its button hears the key after it and
// sees that it is already handled.
function useCloseOnEscape(open: boolean, close: () => void) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.preventDefault();
      close();
    }
    if (open) document.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open, close]);
}

interface FillFromDropdownState {
  readonly open: boolean;
  readonly search: string;
  readonly setSearch: Dispatch<SetStateAction<string>>;
  readonly pos: AnchoredPanelCoordinates | null;
  readonly wrapRef: RefObject<HTMLDivElement | null>;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
  readonly panelRef: RefObject<HTMLDivElement | null>;
  readonly close: () => void;
  readonly toggle: () => void;
}

interface DropdownRefs {
  readonly wrapRef: RefObject<HTMLDivElement | null>;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
  readonly panelRef: RefObject<HTMLDivElement | null>;
}

function useDropdownRefs(): DropdownRefs {
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  return { wrapRef, triggerRef, panelRef };
}

// The panel is portalled out of the trigger's subtree, so it contributes its
// own ref alongside the wrapper.
function useDismissDropdown(open: boolean, { wrapRef, panelRef }: DropdownRefs, close: () => void) {
  useDismissOnOutsidePointer({
    open,
    refs: [wrapRef, panelRef],
    onDismiss: close,
  });
  useCloseOnEscape(open, close);
}

export function useFillFromDropdown(): FillFromDropdownState {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const refs = useDropdownRefs();
  const pos = useAnchoredPanelPosition(open, refs.triggerRef, fillPanelPosition);

  // Every close path clears the leftover query too, so reopening always starts
  // unfiltered rather than pre-filtered by whatever was typed before.
  const close = useCallback(() => {
    setOpen(false);
    setSearch("");
  }, []);

  useDismissDropdown(open, refs, close);

  return {
    open,
    search,
    setSearch,
    pos,
    ...refs,
    close,
    toggle: open
      ? close
      : () => {
          setOpen(true);
        },
  };
}
