import type { RefObject } from "react";
import {
  type Dispatch,
  type KeyboardEvent as ReactKeyboardEvent,
  type SetStateAction,
  type TouchEvent as ReactTouchEvent,
  useCallback,
  useRef,
  useState,
} from "react";

import type { AnchoredPanelCoordinates } from "../use-anchored-panel-position";
import { useListboxPanelBehavior } from "./use-listbox-panel-behavior";

const SWIPE_THRESHOLD_PX = 50;

interface PeriodListboxNavArgs {
  readonly instanceId: string;
  readonly currentIndex: number;
  readonly periodOptionIds: readonly string[];
  readonly selectedPeriodId: string | undefined;
  readonly navigateTo: (periodId: string) => void;
  readonly onPrev: () => void;
  readonly onNext: () => void;
}

// Open/highlight state plus the two ways a period gets chosen. `openListbox`
// stays out of the public surface — only the keyboard handlers need it.
function useListboxSelection({
  currentIndex,
  selectedPeriodId,
  navigateTo,
}: Pick<PeriodListboxNavArgs, "currentIndex" | "selectedPeriodId" | "navigateTo">) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(currentIndex);

  const selectOption = useCallback(
    (periodId: string) => {
      // Re-selecting the current period is a no-op (matches native <select>
      // semantics). This also keeps a single-option fallback navigator inert
      // so a head urlBuilder never jumps a viewer/lead surface to /head/report.
      if (periodId !== selectedPeriodId) navigateTo(periodId);
      setOpen(false);
    },
    [navigateTo, selectedPeriodId],
  );

  // Opening anchors the highlight on the currently selected option — done in
  // the open EVENT (openListbox/toggleOpen own every open transition), not in
  // a state-sync effect.
  const openListbox = useCallback(() => {
    setActiveIdx(currentIndex);
    setOpen(true);
  }, [currentIndex]);

  const toggleOpen = useCallback(() => {
    if (open) {
      setOpen(false);
      return;
    }
    openListbox();
  }, [open, openListbox]);

  return {
    selection: {
      open,
      setOpen,
      activeIdx,
      setActiveIdx,
      toggleOpen,
      selectOption,
    },
    openListbox,
  };
}

interface ListboxKeyHandlerArgs {
  readonly open: boolean;
  readonly activeIdx: number;
  readonly setActiveIdx: Dispatch<SetStateAction<number>>;
  readonly periodOptionIds: readonly string[];
  readonly selectOption: (periodId: string) => void;
  readonly openListbox: () => void;
}

function createListboxKeyHandlers({
  open,
  activeIdx,
  setActiveIdx,
  periodOptionIds,
  selectOption,
  openListbox,
}: ListboxKeyHandlerArgs) {
  function handleListKeyDown(e: ReactKeyboardEvent<HTMLButtonElement | HTMLDivElement>) {
    // An empty list has nothing to navigate to — keep the anchor index valid.
    if (periodOptionIds.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, periodOptionIds.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIdx((i) => Math.max(Math.min(i, periodOptionIds.length - 1) - 1, 0));
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIdx(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIdx(periodOptionIds.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      const id = periodOptionIds.at(activeIdx);
      if (id) selectOption(id);
    }
  }

  function handleTriggerKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (open) {
      handleListKeyDown(e);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter") {
      e.preventDefault();
      openListbox();
    }
  }

  return { handleTriggerKeyDown, handleListKeyDown };
}

// Swipe gesture. Left = next week, right = previous week.
function useSwipeNavigation(onPrev: () => void, onNext: () => void) {
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  function handleTouchStart(e: ReactTouchEvent<HTMLDivElement>) {
    const t = Array.from(e.touches).at(0);
    touchStartRef.current = t ? { x: t.clientX, y: t.clientY } : null;
  }

  function handleTouchEnd(e: ReactTouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (start === null) return;
    const t = Array.from(e.changedTouches).at(0);
    if (!t) return;
    const deltaX = t.clientX - start.x;
    const deltaY = t.clientY - start.y;
    // Only a horizontally dominant swipe navigates periods — a mostly
    // vertical scroll with sideways drift must not jump the report.
    if (Math.abs(deltaX) < SWIPE_THRESHOLD_PX || Math.abs(deltaX) <= Math.abs(deltaY)) {
      return;
    }
    if (deltaX < 0) onNext();
    else onPrev();
  }

  return { handleTouchStart, handleTouchEnd };
}

// PeriodNavigator listbox + swipe: trigger + portaled panel (native <option>
// can't host badges). Focus stays on the trigger; highlight via aria-activedescendant.
interface PeriodListboxNavState {
  handleTouchStart: (e: ReactTouchEvent<HTMLDivElement>) => void;
  handleTouchEnd: (e: ReactTouchEvent<HTMLDivElement>) => void;
  handleTriggerKeyDown: (e: ReactKeyboardEvent<HTMLButtonElement>) => void;
  handleListKeyDown: (e: ReactKeyboardEvent<HTMLButtonElement | HTMLDivElement>) => void;
  activeIdx: number;
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  setActiveIdx: Dispatch<SetStateAction<number>>;
  toggleOpen: () => void;
  selectOption: (periodId: string) => void;
  listboxId: string;
  optionIdPrefix: string;
  hasOptions: boolean;
  triggerRef: RefObject<HTMLButtonElement | null>;
  panelRef: RefObject<HTMLDivElement | null>;
  panelPos: AnchoredPanelCoordinates | null;
}

export function usePeriodListboxNav({
  instanceId,
  currentIndex,
  periodOptionIds,
  selectedPeriodId,
  navigateTo,
  onPrev,
  onNext,
}: PeriodListboxNavArgs): PeriodListboxNavState {
  // Per-instance scoped listbox/option ids so two navigators on one page
  // never collide on the DOM ids that aria-controls / aria-activedescendant
  // reference.
  const listboxId = `period-listbox-${instanceId}`;
  const optionIdPrefix = `period-option-${instanceId}-`;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const { selection, openListbox } = useListboxSelection({
    currentIndex,
    selectedPeriodId,
    navigateTo,
  });
  const { open, setOpen } = selection;
  // The option set can shrink while the panel is open (archive/refetch):
  // a stale activeIdx would leave aria-activedescendant dangling on a
  // removed option. Clamp at read so highlight, select and aria all agree.
  const activeIdx = Math.max(
    0,
    Math.min(selection.activeIdx, Math.max(0, periodOptionIds.length - 1)),
  );
  const panelPos = useListboxPanelBehavior({
    open,
    setOpen,
    activeIdx,
    optionIdPrefix,
    triggerRef,
    panelRef,
  });

  const keyHandlers = createListboxKeyHandlers({
    open,
    activeIdx,
    setActiveIdx: selection.setActiveIdx,
    periodOptionIds,
    selectOption: selection.selectOption,
    openListbox,
  });
  const swipeHandlers = useSwipeNavigation(onPrev, onNext);

  return {
    listboxId,
    optionIdPrefix,
    hasOptions: periodOptionIds.length > 0,
    triggerRef,
    panelRef,
    panelPos,
    ...selection,
    activeIdx,
    ...keyHandlers,
    ...swipeHandlers,
  };
}
