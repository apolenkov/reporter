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

// Opening anchors the highlight on the currently selected option — done in
// the open EVENT (openListbox/toggleOpen own every open transition), not in
// a state-sync effect.
function useListboxOpening({
  open,
  setOpen,
  setActiveIdx,
  currentIndex,
}: {
  readonly open: boolean;
  readonly setOpen: Dispatch<SetStateAction<boolean>>;
  readonly setActiveIdx: Dispatch<SetStateAction<number>>;
  readonly currentIndex: number;
}) {
  const openListbox = useCallback(() => {
    setActiveIdx(currentIndex);
    setOpen(true);
  }, [currentIndex, setActiveIdx, setOpen]);

  const toggleOpen = useCallback(() => {
    if (open) {
      setOpen(false);
      return;
    }
    openListbox();
  }, [open, openListbox, setOpen]);

  return { openListbox, toggleOpen };
}

function useSelectOption({
  selectedPeriodId,
  navigateTo,
  setOpen,
}: Pick<PeriodListboxNavArgs, "selectedPeriodId" | "navigateTo"> & {
  readonly setOpen: Dispatch<SetStateAction<boolean>>;
}) {
  return useCallback(
    (periodId: string) => {
      // Re-selecting the current period is a no-op (matches native select
      // semantics). This also keeps a single-option fallback navigator inert
      // so a head urlBuilder never jumps a viewer/lead surface to /head/report.
      if (periodId !== selectedPeriodId) navigateTo(periodId);
      setOpen(false);
    },
    [navigateTo, selectedPeriodId, setOpen],
  );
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

  const selectOption = useSelectOption({ selectedPeriodId, navigateTo, setOpen });
  const { openListbox, toggleOpen } = useListboxOpening({
    open,
    setOpen,
    setActiveIdx,
    currentIndex,
  });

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

// The highlight move a key asks for, or null when the key does not move it.
function highlightMove(key: string, lastIndex: number): ((index: number) => number) | null {
  if (key === "ArrowDown") return (i) => Math.min(i + 1, lastIndex);
  if (key === "ArrowUp") return (i) => Math.max(Math.min(i, lastIndex) - 1, 0);
  if (key === "Home") return () => 0;
  if (key === "End") return () => lastIndex;
  return null;
}

function handleOpenListKey(
  e: ReactKeyboardEvent<HTMLButtonElement | HTMLDivElement>,
  { activeIdx, setActiveIdx, periodOptionIds, selectOption }: ListboxKeyHandlerArgs,
): void {
  // An empty list has nothing to navigate to — keep the anchor index valid.
  if (periodOptionIds.length === 0) return;
  const move = highlightMove(e.key, periodOptionIds.length - 1);
  if (move !== null) {
    e.preventDefault();
    setActiveIdx(move);
    return;
  }
  if (e.key !== "Enter" && e.key !== " ") return;
  e.preventDefault();
  const id = periodOptionIds.at(activeIdx);
  if (id) selectOption(id);
}

function createListboxKeyHandlers(args: ListboxKeyHandlerArgs) {
  function handleListKeyDown(e: ReactKeyboardEvent<HTMLButtonElement | HTMLDivElement>) {
    handleOpenListKey(e, args);
  }

  function handleTriggerKeyDown(e: ReactKeyboardEvent<HTMLButtonElement>) {
    if (args.open) {
      handleListKeyDown(e);
      return;
    }
    if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Enter") {
      e.preventDefault();
      args.openListbox();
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

// Per-instance scoped listbox/option ids so two navigators on one page
// never collide on the DOM ids that aria-controls / aria-activedescendant
// reference.
function useListboxElements(instanceId: string) {
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  return {
    listboxId: `period-listbox-${instanceId}`,
    optionIdPrefix: `period-option-${instanceId}-`,
    triggerRef,
    panelRef,
  };
}

// The option set can shrink while the panel is open (archive/refetch):
// a stale activeIdx would leave aria-activedescendant dangling on a
// removed option. Clamp at read so highlight, select and aria all agree.
function clampToOptions(activeIdx: number, optionCount: number): number {
  return Math.max(0, Math.min(activeIdx, Math.max(0, optionCount - 1)));
}

interface ListboxControlArgs {
  readonly elements: ReturnType<typeof useListboxElements>;
  readonly listbox: ReturnType<typeof useListboxSelection>;
  readonly periodOptionIds: readonly string[];
}

// Highlight, anchored panel and keyboard handlers over the clamped option.
function useListboxControls({ elements, listbox, periodOptionIds }: ListboxControlArgs) {
  const { selection, openListbox } = listbox;
  const { open, setOpen, setActiveIdx, selectOption } = selection;
  const { optionIdPrefix, triggerRef, panelRef } = elements;
  const activeIdx = clampToOptions(selection.activeIdx, periodOptionIds.length);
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
    setActiveIdx,
    periodOptionIds,
    selectOption,
    openListbox,
  });
  return { activeIdx, panelPos, keyHandlers };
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
  const elements = useListboxElements(instanceId);
  const listbox = useListboxSelection({ currentIndex, selectedPeriodId, navigateTo });
  const { activeIdx, panelPos, keyHandlers } = useListboxControls({
    elements,
    listbox,
    periodOptionIds,
  });
  const swipeHandlers = useSwipeNavigation(onPrev, onNext);

  return {
    ...elements,
    hasOptions: periodOptionIds.length > 0,
    panelPos,
    ...listbox.selection,
    activeIdx,
    ...keyHandlers,
    ...swipeHandlers,
  };
}
