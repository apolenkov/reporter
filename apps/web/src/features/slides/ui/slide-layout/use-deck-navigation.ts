"use client";

import { type RefObject, useEffect, useRef, useState } from "react";

import {
  isEditableTarget,
  matchesShortcut,
  type ShortcutId,
} from "../../../../shared/lib/keyboard/shortcut-registry";
import type { SlideAddress } from "../../../../shared/ui/report-shell/segmented-toggle/use-report-shell-url-state";
import type { MeetingSlide } from "../../model/product-scope/meeting-slide-layout";

const SWIPE_DISTANCE = 60;
// A swipe goes this many times further sideways than up or down.
const SWIPE_SLOPE = 2;

/**
 * The slide of the key. A part that is gone gives way to the last part of its
 * product, a product that is gone to the first slide.
 */
function selectedSlideIndex(slides: readonly MeetingSlide[], key: string | null): number {
  const exact = slides.findIndex((slide) => slide.key === key);
  if (exact !== -1 || key === null) return Math.max(exact, 0);
  const productKey = key.slice(0, key.lastIndexOf(":"));
  const sameProduct = slides.filter((slide) => slide.product.key === productKey);
  const last = sameProduct.at(-1);
  return last === undefined ? 0 : slides.indexOf(last);
}

interface Position {
  readonly index: number;
  readonly total: number;
}

const KEY_TARGETS: readonly (readonly [ShortcutId, (position: Position) => number])[] = [
  ["slidesNext", ({ index }) => index + 1],
  ["slidesPrev", ({ index }) => index - 1],
  ["slidesFirst", () => 0],
  ["slidesLast", ({ total }) => total - 1],
];

// Modified keys belong to the browser and assistive technology, keys inside a
// field or a dialog to whoever is typing there.
function keyBelongsElsewhere(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
    return true;
  }
  const { target } = event;
  if (isEditableTarget(target)) return true;
  return (
    target instanceof Element &&
    target.closest(
      'dialog, [role$="dialog"], [role="menu"], [role="menubar"], [role="listbox"], [role="combobox"], [role="textbox"], details[open]',
    ) !== null
  );
}

function useDeckKeys(
  rootRef: RefObject<HTMLElement | null>,
  pageKeys: boolean,
  { index, total, go }: Position & { readonly go: (index: number) => void },
): void {
  useEffect(() => {
    const root = rootRef.current;
    if (root === null) return;
    const onKey = (event: Event): void => {
      if (!(event instanceof KeyboardEvent)) return;
      if (total === 0 || keyBelongsElsewhere(event)) return;
      const match = KEY_TARGETS.find(([id]) => matchesShortcut(event, id));
      if (match === undefined) return;
      event.preventDefault();
      go(match[1]({ index, total }));
    };
    const target = pageKeys ? root.ownerDocument : root;
    target.addEventListener("keydown", onKey);
    return () => {
      target.removeEventListener("keydown", onKey);
    };
  });
}

// One finger moved sideways: a pinch and a vertical scroll are left alone.
function swipeStep(start: Touch, end: Touch): number {
  const across = end.clientX - start.clientX;
  const down = Math.abs(end.clientY - start.clientY);
  if (Math.abs(across) < SWIPE_DISTANCE || Math.abs(across) < SWIPE_SLOPE * down) return 0;
  return across < 0 ? 1 : -1;
}

function useDeckSwipe(
  surfaceRef: RefObject<HTMLElement | null>,
  onStep: (step: number) => void,
): void {
  // A render in the middle of a swipe replaces the listeners, not its start.
  const startRef = useRef<Touch | null>(null);
  useEffect(() => {
    const surface = surfaceRef.current;
    if (surface === null) return;
    const onStart = (event: TouchEvent): void => {
      startRef.current = event.touches.length === 1 ? (event.touches[0] ?? null) : null;
    };
    const onEnd = (event: TouchEvent): void => {
      const end = event.changedTouches[0];
      const start = startRef.current;
      startRef.current = null;
      const step = start === null || end === undefined ? 0 : swipeStep(start, end);
      if (step !== 0) onStep(step);
    };
    surface.addEventListener("touchstart", onStart, { passive: true });
    surface.addEventListener("touchend", onEnd);
    return () => {
      surface.removeEventListener("touchstart", onStart);
      surface.removeEventListener("touchend", onEnd);
    };
  });
}

interface DeckNavigationInput {
  readonly slides: readonly MeetingSlide[];
  readonly slide?: SlideAddress | undefined;
  readonly selectedKey: string | null;
  readonly onSelect: (key: string) => void;
  readonly continuous?: boolean;
  readonly pageKeys?: boolean;
  readonly rootRef: RefObject<HTMLElement | null>;
  readonly surfaceRef: RefObject<HTMLElement | null>;
}

function useReaderIndex(slides: readonly MeetingSlide[], address: SlideAddress | undefined) {
  const [linked, setLinked] = useState<{
    source: string | undefined;
    index: number;
    key: string;
  } | null>(null);
  const requested = address?.index ?? 0;
  const sameLink = linked && linked.source === address?.source && linked.index === requested;
  const index = sameLink
    ? selectedSlideIndex(slides, linked.key)
    : Math.min(requested, Math.max(0, slides.length - 1));
  const key = slides[index]?.key;
  if (address && key !== undefined && (!sameLink || linked.key !== key)) {
    setLinked({ source: address.source, index: requested, key });
  }
  useEffect(() => {
    if (address && key !== undefined && address.index !== index) address.select(index);
  }, [address, index, key]);
  return index;
}

/** Selection by slide key, with the paging keys and the swipe of a deck. */
export function useDeckNavigation({
  slides,
  selectedKey,
  slide: address,
  onSelect,
  rootRef,
  continuous = false,
  pageKeys = false,
  surfaceRef,
}: DeckNavigationInput): { readonly index: number; readonly go: (index: number) => void } {
  const lastIndex = Math.max(0, slides.length - 1);
  const readerIndex = useReaderIndex(slides, address);
  const index = address ? readerIndex : selectedSlideIndex(slides, selectedKey);
  const go = (next: number): void => {
    const target = Math.min(Math.max(next, 0), lastIndex);
    const slide = slides[target];
    if (slide === undefined) return;
    if (address) address.select(target);
    else onSelect(slide.key);
  };
  useDeckKeys(rootRef, pageKeys, { index, total: continuous ? 0 : slides.length, go });
  useDeckSwipe(surfaceRef, (step) => {
    go(index + step);
  });
  return { index, go };
}
