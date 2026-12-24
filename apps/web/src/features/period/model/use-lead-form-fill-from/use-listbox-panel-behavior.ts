"use client";

import {
  type Dispatch,
  type RefObject,
  type SetStateAction,
  useCallback,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";

import { useDismissOnOutsidePointer } from "../../../../shared/hooks/browser/use-dismiss-on-outside-pointer";
import { useDialogFocus } from "../../../../shared/hooks/dialogs/use-dialog-focus";
import { ANCHORED_PANEL_GAP_PX, useAnchoredPanelPosition } from "../use-anchored-panel-position";

const PANEL_VIEWPORT_GUTTER_PX = 16;
const PERIOD_PANEL_MAX_HEIGHT_PX = 280;

interface PanelAnchorRect {
  readonly left: number;
  readonly width: number;
  readonly top: number;
  readonly bottom: number;
}

interface PanelPosition {
  top: number | undefined;
  bottom: number | undefined;
  maxHeight: number;
  left: number;
  width: number;
}

function verticalPlacement(
  rect: PanelAnchorRect,
  viewportHeight: number,
): Pick<PanelPosition, "top" | "bottom" | "maxHeight"> {
  const roomBelow = Math.max(
    0,
    viewportHeight - PANEL_VIEWPORT_GUTTER_PX - rect.bottom - ANCHORED_PANEL_GAP_PX,
  );
  const roomAbove = Math.max(0, rect.top - ANCHORED_PANEL_GAP_PX - PANEL_VIEWPORT_GUTTER_PX);
  const above = roomBelow < PERIOD_PANEL_MAX_HEIGHT_PX && roomAbove > roomBelow;
  return {
    top: above
      ? undefined
      : Math.max(PANEL_VIEWPORT_GUTTER_PX, rect.bottom + ANCHORED_PANEL_GAP_PX),
    bottom: above
      ? Math.max(PANEL_VIEWPORT_GUTTER_PX, viewportHeight - rect.top + ANCHORED_PANEL_GAP_PX)
      : undefined,
    maxHeight: Math.min(PERIOD_PANEL_MAX_HEIGHT_PX, above ? roomAbove : roomBelow),
  };
}

// Left-anchored and width-matched so the panel lines up under the trigger.
// The width becomes the panel's min-width, which outranks max-width in CSS, so
// a trigger wider than the viewport (clipped by its toolbar) must not pass its
// own width through: it is capped to the gutter-to-gutter space, and left is
// clamped so that capped width fits before the right gutter. The rendered panel
// grows with its content past the trigger width, so its measured width
// (`panelWidth`, 0 until measured) also has to fit before the right gutter.
function horizontalPlacement(
  rect: PanelAnchorRect,
  viewportWidth: number,
  panelWidth: number,
): Pick<PanelPosition, "left" | "width"> {
  const width = Math.min(rect.width, viewportWidth - 2 * PANEL_VIEWPORT_GUTTER_PX);
  const extent = Math.min(
    Math.max(width, panelWidth),
    viewportWidth - 2 * PANEL_VIEWPORT_GUTTER_PX,
  );
  const left = Math.min(
    Math.max(rect.left, PANEL_VIEWPORT_GUTTER_PX),
    viewportWidth - PANEL_VIEWPORT_GUTTER_PX - extent,
  );
  return { left, width };
}

export function leftAnchoredPanelPosition(
  rect: PanelAnchorRect,
  viewport: { readonly width: number; readonly height: number },
  panelWidth = 0,
): PanelPosition {
  return {
    ...verticalPlacement(rect, viewport.height),
    ...horizontalPlacement(rect, viewport.width, panelWidth),
  };
}

// Scroll active option into view; block: "nearest" avoids hover-driven panel jerks.
function useActiveOptionScroll(open: boolean, activeIdx: number, optionIdPrefix: string): void {
  useEffect(() => {
    if (!open) return;
    document.getElementById(`${optionIdPrefix}${activeIdx}`)?.scrollIntoView({ block: "nearest" });
  }, [open, activeIdx, optionIdPrefix]);
}

interface ListboxPanelBehaviorArgs {
  readonly open: boolean;
  readonly setOpen: Dispatch<SetStateAction<boolean>>;
  readonly activeIdx: number;
  readonly optionIdPrefix: string;
  readonly triggerRef: RefObject<HTMLButtonElement | null>;
  readonly panelRef: RefObject<HTMLDivElement | null>;
}

// The panel's measured width, 0 until measured.
function usePanelWidth(open: boolean) {
  const [panelWidth, setPanelWidth] = useState(0);
  // Forget the width when the panel closes (render-phase reset) so a reopen
  // never projects with a stale measurement.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) setPanelWidth(0);
  }
  return [panelWidth, setPanelWidth] as const;
}

// Anchored position of the open panel, corrected by its measured width.
function useMeasuredPanelPosition({
  open,
  triggerRef,
  panelRef,
}: Pick<ListboxPanelBehaviorArgs, "open" | "triggerRef" | "panelRef">) {
  // The panel's content-driven width is only known after it renders: measure
  // it and re-project so the right edge stays inside the gutter. The measured
  // width only moves the panel left, which can only widen it, so this settles.
  const [panelWidth, setPanelWidth] = usePanelWidth(open);
  const project = useCallback(
    (rect: DOMRect) =>
      leftAnchoredPanelPosition(
        rect,
        { width: window.innerWidth, height: window.innerHeight },
        panelWidth,
      ),
    [panelWidth],
  );
  const panelPos = useAnchoredPanelPosition(open, triggerRef, project);
  useLayoutEffect(() => {
    if (!open) return;
    // Layout width: a client rect would be shrunk by the entrance scale.
    const measured = panelRef.current?.offsetWidth;
    if (measured !== undefined) setPanelWidth(measured);
  }, [open, panelPos, panelRef, setPanelWidth]);
  return panelPos;
}

// Everything the portaled listbox panel needs while it is open: anchored
// position, Escape/focus restore, outside-pointer dismiss, highlight in view.
// A close command pre-bound to the panel's open flag for the hook configs below.
function panelCloser(setOpen: Dispatch<SetStateAction<boolean>>): () => void {
  return () => {
    setOpen(false);
  };
}

export function useListboxPanelBehavior({
  open,
  setOpen,
  activeIdx,
  optionIdPrefix,
  triggerRef,
  panelRef,
}: ListboxPanelBehaviorArgs): PanelPosition | null {
  const panelPos = useMeasuredPanelPosition({ open, triggerRef, panelRef });

  // Escape and restore only: focus stays on the trigger, never inside the list.
  useDialogFocus({ open, onClose: panelCloser(setOpen), triggerRef });

  // The panel is portalled, so a press inside either the trigger or the panel
  // keeps the listbox open.
  useDismissOnOutsidePointer({
    open,
    refs: [triggerRef, panelRef],
    onDismiss: panelCloser(setOpen),
  });
  useActiveOptionScroll(open, activeIdx, optionIdPrefix);

  return panelPos;
}
