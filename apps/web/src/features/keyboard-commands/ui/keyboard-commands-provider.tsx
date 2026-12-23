"use client";

import type { Role } from "@weeklyreport/shared";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type JSX, type ReactNode, useEffect, useRef, useState } from "react";

import { useIsMac } from "../../../shared/hooks/browser/use-is-mac";
import { useSession } from "../../../shared/lib/auth/session-provider";
import { QUICK_JUMP_EVENT, requestJumpTarget } from "../../../shared/lib/keyboard/keyboard-events";
import {
  isEditableTarget,
  type KeyboardScreen,
  matchesShortcut,
  resolveKeyboardScreen,
} from "../../../shared/lib/keyboard/shortcut-registry";
import { QuickJumpDialog } from "./quick-jump-dialog";
import { ShortcutsDialog } from "./shortcuts-dialog";

const OPEN_MODAL_SELECTOR = [
  '[data-slot="dialog-content"]',
  '[data-slot="sheet-content"]',
  '[role="dialog"][aria-modal="true"]',
  '[role="alertdialog"][aria-modal="true"]',
].join(",");

function hasOpenModal(): boolean {
  return document.querySelector(OPEN_MODAL_SELECTOR) !== null;
}

const TARGET_WAIT_MS = 5000;

function hashTargetId(href: string): string | null {
  const hash = href.split("#")[1];
  return hash ? decodeURIComponent(hash) : null;
}

// A product header owns the focusable toggle; a lead's product is focusable itself.
function focusJumpTarget(id: string): boolean {
  const target = document.getElementById(id);
  if (!target) return false;
  target.scrollIntoView({ block: "start" });
  (document.getElementById(`${id}-toggle`) ?? target).focus({ preventScroll: true });
  return true;
}

// Moves focus once the palette is closed. The product may appear only after the
// report switches its view, so an absent target is awaited for a short time.
function usePendingFocus(paletteOpen: boolean) {
  const pendingFocusIdRef = useRef<string | null>(null);
  useEffect(() => {
    const id = pendingFocusIdRef.current;
    if (paletteOpen || id === null) return;
    pendingFocusIdRef.current = null;
    if (focusJumpTarget(id)) return;
    const observer = new MutationObserver(() => {
      if (focusJumpTarget(id)) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    requestJumpTarget(id);
    const timer = window.setTimeout(() => {
      observer.disconnect();
    }, TARGET_WAIT_MS);
    return () => {
      observer.disconnect();
      window.clearTimeout(timer);
    };
  }, [paletteOpen]);
  return (id: string | null) => {
    pendingFocusIdRef.current = id;
  };
}

// An absent target belongs to another page; the pending focus moves there after it.
function useJumpTo(closePalette: () => void, focusAfterClose: (id: string | null) => void) {
  const router = useRouter();
  return ({ href }: { readonly href: string }) => {
    closePalette();
    const id = hashTargetId(href);
    focusAfterClose(id);
    if (id === null || !document.getElementById(id)) router.push(href);
  };
}

function dialogForKey(event: KeyboardEvent): "palette" | "help" | null {
  if (matchesShortcut(event, "quickJump")) return "palette";
  if (matchesShortcut(event, "shortcutsHelp") && !isEditableTarget(event.target)) return "help";
  return null;
}

function handleShortcutKey(
  event: KeyboardEvent,
  setPaletteOpen: (open: boolean) => void,
  setHelpOpen: (open: boolean) => void,
): void {
  if (event.defaultPrevented || event.isComposing) return;
  const dialog = dialogForKey(event);
  if (dialog === null || hasOpenModal()) return;
  event.preventDefault();
  if (dialog === "palette") setPaletteOpen(true);
  else setHelpOpen(true);
}

function useShortcutDialogEvents(
  setPaletteOpen: (open: boolean) => void,
  setHelpOpen: (open: boolean) => void,
): void {
  useEffect(() => {
    const openPalette = () => {
      setPaletteOpen(true);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      handleShortcutKey(event, setPaletteOpen, setHelpOpen);
    };
    window.addEventListener(QUICK_JUMP_EVENT, openPalette);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(QUICK_JUMP_EVENT, openPalette);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [setHelpOpen, setPaletteOpen]);
}

// A change of page closes both dialogs.
function useDialogsOfPage(pathname: string) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [renderedPathname, setRenderedPathname] = useState(pathname);
  if (pathname !== renderedPathname) {
    setRenderedPathname(pathname);
    if (paletteOpen) setPaletteOpen(false);
    if (helpOpen) setHelpOpen(false);
  }
  const closePalette = () => {
    setPaletteOpen(false);
  };
  const closeHelp = () => {
    setHelpOpen(false);
  };
  return { paletteOpen, setPaletteOpen, closePalette, helpOpen, setHelpOpen, closeHelp };
}

interface ActiveKeyboardCommandsProps {
  readonly role: Role;
  readonly pathname: string;
  readonly screen: KeyboardScreen;
}

function ActiveKeyboardCommands({ role, pathname, screen }: ActiveKeyboardCommandsProps) {
  const isMac = useIsMac();
  const dialogs = useDialogsOfPage(pathname);
  const { closePalette } = dialogs;
  const focusAfterClose = usePendingFocus(dialogs.paletteOpen);
  useShortcutDialogEvents(dialogs.setPaletteOpen, dialogs.setHelpOpen);
  const jumpTo = useJumpTo(closePalette, focusAfterClose);

  return (
    <>
      <QuickJumpDialog
        open={dialogs.paletteOpen}
        role={role}
        onClose={closePalette}
        onSelect={jumpTo}
      />
      <ShortcutsDialog
        open={dialogs.helpOpen}
        role={role}
        screen={screen}
        isMac={isMac}
        onClose={dialogs.closeHelp}
      />
    </>
  );
}

// Global keyboard layer of every signed-in screen: quick jump, the shortcut
// list and the header-triggered events that open the same two dialogs.
export function KeyboardCommandsProvider({
  children,
}: {
  readonly children: ReactNode;
}): JSX.Element {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user } = useSession();
  const role = user?.role ?? null;
  return (
    <>
      {children}
      {role !== null && (
        <ActiveKeyboardCommands
          role={role}
          pathname={pathname}
          screen={resolveKeyboardScreen(pathname, searchParams)}
        />
      )}
    </>
  );
}
