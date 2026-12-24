"use client";

import { type RefObject, useCallback, useEffect, useRef, useState } from "react";

import { matchesShortcut } from "../../lib/keyboard/shortcut-registry";

// Keys that belong to typing rather than to the f-toggle, whichever field they
// come from: held modifiers, IME composition, key repeat, a handled event, and
// text-entry targets.
function keyBelongsToTyping(e: KeyboardEvent): boolean {
  if (
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.shiftKey ||
    e.isComposing ||
    e.repeat ||
    e.defaultPrevented
  )
    return true;
  const target = e.target as HTMLElement | null;
  const tag = target?.tagName;
  return (
    tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target?.isContentEditable === true
  );
}

interface FullscreenListenerContext {
  enabled: boolean;
  toggle: () => void;
  focusOnExitRef?: RefObject<HTMLElement | null> | undefined;
}

// Mounts the fullscreenchange and f-key listeners; returns their removal.
function listenForFullscreen(toggle: () => void, onChange: (next: boolean) => void): () => void {
  function onFullscreenChange() {
    onChange(!!document.fullscreenElement);
  }
  function onKey(e: KeyboardEvent) {
    if (keyBelongsToTyping(e)) return;
    if (matchesShortcut(e, "fullscreen")) toggle();
  }
  document.addEventListener("fullscreenchange", onFullscreenChange);
  document.addEventListener("keydown", onKey);
  return () => {
    document.removeEventListener("fullscreenchange", onFullscreenChange);
    document.removeEventListener("keydown", onKey);
  };
}

// Tracks the fullscreen flag while enabled.
function useTrackedFullscreen(context: FullscreenListenerContext): boolean {
  const { enabled, toggle, focusOnExitRef } = context;
  const [isFullscreen, setIsFullscreen] = useState(false);
  const wasFullscreenRef = useRef(false);
  useEffect(() => {
    if (!enabled) return;
    return listenForFullscreen(toggle, (next) => {
      setIsFullscreen(next);
      // On the transition OUT of fullscreen, return focus to a stable control so
      // keyboard users are not stranded on the now-unmounted floating pill.
      if (wasFullscreenRef.current && !next) focusOnExitRef?.current?.focus();
      wasFullscreenRef.current = next;
    });
  }, [toggle, enabled, focusOnExitRef]);

  // When the deck surface stops being a slide surface (or unmounts), the
  // fullscreen element leaves the DOM and the browser exits fullscreen with
  // no listener left to observe the change, so the stale state is dropped in
  // this cleanup instead of on the removed listener. Scoped to `enabled` only
  // so churn of the error callback identity never resets it.
  useEffect(() => {
    if (!enabled) return;
    return () => {
      setIsFullscreen(false);
      wasFullscreenRef.current = false;
    };
  }, [enabled]);
  return isFullscreen;
}

// Denial without transient activation / in iframe contexts is expected, but a
// genuine failure must stay observable through the callback.
function requestFullscreenToggle(
  el: HTMLElement,
  reportFailure: (kind: FullscreenFailureKind, error: unknown) => void,
): void {
  if (document.fullscreenElement) {
    document.exitFullscreen().catch((error: unknown) => {
      reportFailure("exit", error);
    });
  } else {
    el.requestFullscreen().catch((error: unknown) => {
      reportFailure("request", error);
    });
  }
}

export interface FullscreenHandle {
  readonly isFullscreen: boolean;
  readonly toggle: () => void;
}

// Which fullscreen transition rejected: entering (request) or exiting (exit).
export type FullscreenFailureKind = "request" | "exit";

export interface UseFullscreenOptions {
  readonly focusOnExitRef?: RefObject<HTMLElement | null> | undefined;
  readonly enabled?: boolean | undefined;
  readonly onFullscreenError?: ((kind: FullscreenFailureKind, error: unknown) => void) | undefined;
}

// Single owner of a slide deck's fullscreen state and keyboard listener —
// deck surfaces must not register their own, or exit focus and the f-key
// guard fork.
export function useFullscreen(
  targetRef: RefObject<HTMLElement | null>,
  { focusOnExitRef, enabled = true, onFullscreenError }: UseFullscreenOptions = {},
): FullscreenHandle {
  const toggle = useCallback(() => {
    const el = targetRef.current;
    if (!el) return;
    requestFullscreenToggle(el, (kind, error) => onFullscreenError?.(kind, error));
  }, [targetRef, onFullscreenError]);
  const isFullscreen = useTrackedFullscreen({ enabled, toggle, focusOnExitRef });
  return { isFullscreen, toggle };
}
