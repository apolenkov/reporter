"use client";

import { useRouter } from "next/navigation";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";

import { useTranslations } from "../../../../i18n/provider";
import {
  isLeaveApproved,
  resetLeaveApproval,
  runApprovedClientNavigation,
  runApprovedDocumentNavigation,
} from "../../../../shared/lib/leave-guard/leave-guard";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";

function isSameDocumentHashLink(anchor: HTMLAnchorElement): boolean {
  const href = anchor.getAttribute("href");
  if (href?.includes("#") !== true) return false;

  const destination = new URL(anchor.href, window.location.href);
  const current = new URL(window.location.href);
  return (
    destination.origin === current.origin &&
    destination.pathname === current.pathname &&
    destination.search === current.search
  );
}

function shouldConfirmNavigation(event: MouseEvent): boolean {
  if (
    event.defaultPrevented ||
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    !(event.target instanceof Element)
  ) {
    return false;
  }

  const anchor = event.target.closest<HTMLAnchorElement>("a[href]");
  if (anchor === null || anchor.hasAttribute("download")) return false;

  const target = anchor.target.toLowerCase();
  return (target === "" || target === "_self") && !isSameDocumentHashLink(anchor);
}

function navigationHref(event: MouseEvent): string | null {
  if (!(event.target instanceof Element)) return null;
  return event.target.closest<HTMLAnchorElement>("a[href]")?.href ?? null;
}

function isAppAddress(destination: URL): boolean {
  return (
    destination.origin === window.location.origin &&
    (destination.protocol === "http:" || destination.protocol === "https:")
  );
}

function navigateTo(href: string, push: (path: string) => void): void {
  const destination = new URL(href, window.location.href);
  if (isAppAddress(destination)) {
    const path = `${destination.pathname}${destination.search}${destination.hash}`;
    runApprovedClientNavigation(() => {
      push(path);
    });
    return;
  }
  runApprovedDocumentNavigation(() => {
    window.location.assign(destination.href);
  });
}

// Mounted only while the dialog is open, so components with an idle guard do
// not require the app router context in isolated tests.
function RouterBridge({
  pushRef,
}: {
  readonly pushRef: RefObject<((path: string) => void) | null>;
}): null {
  const router = useRouter();
  useImperativeHandle(
    pushRef,
    () => (path: string) => {
      router.push(path);
    },
    [router],
  );
  return null;
}

interface UnloadGuardOptions {
  /** The input survives a move inside the app, so only leaving the app loses it. */
  readonly keptInApp?: boolean | undefined;
  /** The input survives a move to another view of the same page address. */
  readonly keptOnPage?: boolean | undefined;
  /** What gets lost, when it is not an open editor. */
  readonly description?: string | undefined;
}

interface KeptInput {
  readonly keptInApp: boolean;
  readonly keptOnPage: boolean;
}

function preventUnload(event: BeforeUnloadEvent): void {
  if (isLeaveApproved()) return;
  event.preventDefault();
}

function inputSurvives(destination: URL, { keptInApp, keptOnPage }: KeptInput): boolean {
  if (!isAppAddress(destination)) return false;
  return keptInApp || (keptOnPage && destination.pathname === window.location.pathname);
}

// The address a click would leave to and lose the input by, if any.
function losingHref(event: MouseEvent, kept: KeptInput): string | null {
  if (!shouldConfirmNavigation(event)) return null;
  const href = navigationHref(event);
  if (href === null) return null;
  return inputSurvives(new URL(href, window.location.href), kept) ? null : href;
}

function createClickGuard(
  kept: KeptInput,
  claim: (href: string) => void,
): (event: MouseEvent) => void {
  return (event) => {
    const href = losingHref(event, kept);
    if (href === null) return;
    event.preventDefault();
    event.stopPropagation();
    claim(href);
  };
}

function listenForLeaving(onClick: (event: MouseEvent) => void): () => void {
  window.addEventListener("beforeunload", preventUnload);
  document.addEventListener("click", onClick, true);
  return () => {
    window.removeEventListener("beforeunload", preventUnload);
    document.removeEventListener("click", onClick, true);
  };
}

function useGuardedDestination(enabled: boolean, { keptInApp, keptOnPage }: KeptInput) {
  const [open, setOpen] = useState(false);
  const destinationRef = useRef<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const claim = (href: string): void => {
      if (destinationRef.current !== null) return;
      destinationRef.current = href;
      setOpen(true);
    };
    const stopListening = listenForLeaving(createClickGuard({ keptInApp, keptOnPage }, claim));
    return () => {
      stopListening();
      destinationRef.current = null;
      resetLeaveApproval();
      setOpen(false);
    };
  }, [enabled, keptInApp, keptOnPage]);

  const stay = (): void => {
    destinationRef.current = null;
    setOpen(false);
  };
  const takeDestination = (): string | null => {
    const href = destinationRef.current;
    stay();
    return href;
  };
  return { open, stay, takeDestination };
}

// An open composer owns values that are not yet part of the autosaved draft.
export function useInlineEditUnloadGuard(
  enabled = true,
  { keptInApp = false, keptOnPage = false, description }: UnloadGuardOptions = {},
): ReactNode {
  const t = useTranslations("leadOverview");
  const { open, stay, takeDestination } = useGuardedDestination(enabled, { keptInApp, keptOnPage });
  const pushRef = useRef<((path: string) => void) | null>(null);

  const leave = (): void => {
    const href = takeDestination();
    if (href === null) return;
    // The bridge is mounted for as long as the dialog that calls this is open.
    navigateTo(href, (path) => pushRef.current?.(path));
  };
  return (
    <>
      <ConfirmationDialog
        open={open}
        onClose={stay}
        onConfirm={leave}
        title={t("leave.title")}
        description={description ?? t("leave.description")}
        confirmLabel={t("leave.confirm")}
        cancelLabel={t("leave.stay")}
        variant="destructive"
      />
      {open ? <RouterBridge pushRef={pushRef} /> : null}
    </>
  );
}
