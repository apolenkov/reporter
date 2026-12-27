"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type ReactNode, useCallback, useEffect, useReducer, useRef } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { CheckIcon as SharedCheckIcon } from "../../icons/action-icons";

const SAVED_REVERT_MS = 1500;

type SaveState = "idle" | "pending" | "saving" | "saved" | "error";

export interface SaveNowButtonState {
  readonly state: SaveState;
  readonly isInFlight: boolean;
  readonly forceSave: () => Promise<void>;
}

interface SaveNowButtonProps {
  autosave: SaveNowButtonState;
  readonly retryOnly?: boolean;
  // The caller owns a conflicting write (e.g. an open update's own Save), so a
  // generic save would exit silently.
  readonly disabled?: boolean;
  readonly onFocusedRetryHidden?: () => void;
}

interface SaveViewKeys {
  readonly ariaLabelKey:
    "saveNow.savingAria" | "saveNow.retryAria" | "saveNow.savedAria" | "saveNow.saveAria";
  readonly labelKey: "saveNow.saving" | "saveNow.retry" | "saveNow.saved" | "saveNow.save";
  readonly icon: ReactNode;
}

// In-flight presentation takes precedence, then error, then the saved flash,
// then the idle/pending Save presentation. The flash is cleared in a passive
// effect, so the commit that carries a failed save still has showSaved set;
// ranking error first keeps that commit from presenting a green check.
function deriveSaveView(state: SaveState, isSaving: boolean, showSaved: boolean): SaveViewKeys {
  if (isSaving)
    return {
      ariaLabelKey: "saveNow.savingAria",
      labelKey: "saveNow.saving",
      icon: undefined,
    };
  if (state === "error")
    return {
      ariaLabelKey: "saveNow.retryAria",
      labelKey: "saveNow.retry",
      icon: <AlertIcon />,
    };
  if (showSaved)
    return { ariaLabelKey: "saveNow.savedAria", labelKey: "saveNow.saved", icon: <CheckIcon /> };
  return { ariaLabelKey: "saveNow.saveAria", labelKey: "saveNow.save", icon: <DiscIcon /> };
}

// The pending revert timer; cancelled on demand and when the button unmounts.
function useRevertTimer() {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);
  useEffect(() => cancel, [cancel]);
  return { timerRef, cancel };
}

// Post-success flash: true for SAVED_REVERT_MS after a save lands, and dropped
// the moment autosave leaves "saved" (new edit → pending, failed save → error)
// rather than waiting out the timer, which would strand a stale green check.
function useSavedFlash(state: SaveState, isInFlight: boolean, onFlashEnd?: () => void): boolean {
  // useReducer reducer: React passes the current state first; the action value wins.
  const [showSaved, setShowSaved] = useReducer((_current: boolean, next: boolean) => next, false);
  const { timerRef: revertTimerRef, cancel: cancelRevert } = useRevertTimer();

  useEffect(() => {
    const landed = state === "saved" && !isInFlight;
    // "saved" with a request still in flight leaves the flash as it is.
    if (!landed && state === "saved") return;
    setShowSaved(landed);
    cancelRevert();
    if (!landed) return;
    revertTimerRef.current = setTimeout(() => {
      onFlashEnd?.();
      setShowSaved(false);
      revertTimerRef.current = null;
    }, SAVED_REVERT_MS);
  }, [state, isInFlight, onFlashEnd, revertTimerRef, cancelRevert]);

  return showSaved;
}

// Keeps Retry shown from a failure until that attempt has settled.
function useRetryLatch(state: SaveState, isInFlight: boolean) {
  const [retryActive, setRetryActive] = useReducer(
    // useReducer reducer: React passes the current state first; the action value wins.
    (_current: boolean, next: boolean) => next,
    state === "error",
  );
  const endRetry = useCallback(() => {
    setRetryActive(false);
  }, []);
  if (state === "error" && !retryActive) {
    setRetryActive(true);
  } else if (retryActive && state !== "error" && state !== "saved" && !isInFlight) {
    setRetryActive(false);
  }
  return { retryActive, endRetry };
}

function useFocusedRemovalRef(onFocusedRetryHidden: (() => void) | undefined) {
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  return useCallback(
    (button: HTMLButtonElement | null) => {
      // Ref detachment runs before removal, while the focused node still exists.
      if (
        button === null &&
        buttonRef.current !== null &&
        buttonRef.current === document.activeElement
      ) {
        onFocusedRetryHidden?.();
      }
      buttonRef.current = button;
    },
    [onFocusedRetryHidden],
  );
}

interface SaveViewButtonProps {
  readonly buttonRef: (button: HTMLButtonElement | null) => void;
  readonly view: SaveViewKeys;
  readonly isSaving: boolean;
  readonly isEnabled: boolean;
  readonly onClick: () => void;
}

function SaveViewButton({ buttonRef, view, isSaving, isEnabled, onClick }: SaveViewButtonProps) {
  const t = useTranslations("leadHeader");
  return (
    <Button
      ref={buttonRef}
      type="button"
      variant={isSaving ? "default" : "outline"}
      size="sm"
      className="min-w-[6.5rem] aria-busy:aria-disabled:opacity-100"
      disabled={!isEnabled && !isSaving}
      busy={isSaving}
      reserveLabels={[
        t("saveNow.save"),
        t("saveNow.saving"),
        t("saveNow.retry"),
        t("saveNow.saved"),
      ]}
      onClick={onClick}
      aria-label={t(view.ariaLabelKey)}
    >
      {view.icon}
      <span>{t(view.labelKey)}</span>
    </Button>
  );
}

export function SaveNowButton({
  autosave,
  retryOnly = false,
  disabled = false,
  onFocusedRetryHidden,
}: Readonly<SaveNowButtonProps>): JSX.Element | null {
  const { state, isInFlight, forceSave } = autosave;
  const { retryActive, endRetry } = useRetryLatch(state, isInFlight);
  const showSaved = useSavedFlash(state, isInFlight, endRetry);
  const setButtonRef = useFocusedRemovalRef(onFocusedRetryHidden);
  const isSaving = isInFlight;
  const isEnabled = (state === "pending" || state === "error") && !isSaving && !disabled;

  function handleClick() {
    if (!isEnabled) return;
    void forceSave();
  }

  if (retryOnly && state !== "error" && !retryActive) return null;

  return (
    <SaveViewButton
      buttonRef={setButtonRef}
      view={deriveSaveView(state, isSaving, showSaved)}
      isSaving={isSaving}
      isEnabled={isEnabled}
      onClick={handleClick}
    />
  );
}

// ---------------------------------------------------------------------------
// Internal icons
// ---------------------------------------------------------------------------

function DiscIcon() {
  return (
    <svg
      data-testid="save-now-disc"
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
      <polyline points="17 21 17 13 7 13 7 21" />
      <polyline points="7 3 7 8 15 8" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <span data-testid="save-now-check" className="inline-flex">
      <SharedCheckIcon className="h-3.5 w-3.5 text-[var(--color-success-foreground)]" />
    </span>
  );
}

function AlertIcon() {
  return (
    <svg
      data-testid="save-now-alert"
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M10.29 3.86 1.82 18a2 2 0 0 1 1.71 3h16.94a2 2 0 0 1 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}
