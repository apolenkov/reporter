"use client";

import { formatOrganizationClock } from "@weeklyreport/shared";
import { Alert } from "@weeklyreport/ui/components/ui/alert";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type FocusEvent, type JSX, useEffect, useLayoutEffect, useRef, useState } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import {
  keepSession,
  type SessionEndWarning,
} from "../../lib/auth/session-continuity/session-keeper";
import { useOrganizationTimeZone, useSession } from "../../lib/auth/session-provider";

// The button leaves with the message: a keyboard user goes back to the field.
function useReturnFocus() {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const cameFromRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    const button = buttonRef.current;
    return () => {
      if (document.activeElement === button) cameFromRef.current?.focus();
    };
  }, []);

  const rememberOrigin = ({ relatedTarget }: FocusEvent) => {
    cameFromRef.current = relatedTarget instanceof HTMLElement ? relatedTarget : null;
  };
  return { buttonRef, rememberOrigin };
}

function ContinueButton({ onContinue }: { readonly onContinue: () => Promise<void> }) {
  const t = useTranslations("site.sessionEnd");
  const [busy, setBusy] = useState(false);
  const { buttonRef, rememberOrigin } = useReturnFocus();

  return (
    <Button
      ref={buttonRef}
      size="touch"
      busy={busy}
      // A press keeps the cursor in the field where the person is typing.
      onMouseDown={(event) => {
        event.preventDefault();
      }}
      onFocus={rememberOrigin}
      onClick={() => {
        setBusy(true);
        void onContinue().finally(() => {
          setBusy(false);
        });
      }}
    >
      {t("continue")}
    </Button>
  );
}

function SessionEndMessage({ endsAt, renew }: SessionEndWarning) {
  const t = useTranslations("site.sessionEnd");
  const locale = useAppLocale();
  const time = formatOrganizationClock(new Date(endsAt), useOrganizationTimeZone(), locale);
  return (
    // The region around it is the status; a second one would be read twice.
    <Alert
      role="none"
      className="pointer-events-auto flex max-w-md flex-wrap items-center gap-3 border-border-strong shadow-xl"
    >
      <p className="min-w-0 flex-1 basis-48">
        {renew ? t("session", { time }) : t("signIn", { time })}
      </p>
      {renew && <ContinueButton onContinue={renew} />}
    </Alert>
  );
}

function SessionEndRegion() {
  const [warning, setWarning] = useState<SessionEndWarning | null>(null);
  useEffect(() => keepSession(setWarning), []);

  return (
    // Always present, so a screen reader announces the message when it appears.
    // A phone keeps the submit button at the bottom, a wide screen has room beside the toasts.
    <div
      role="status"
      aria-live="polite"
      data-notice=""
      data-print-hide="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-(--layer-toast) flex justify-center p-3 xl:top-auto xl:bottom-0 xl:justify-start"
    >
      {warning && <SessionEndMessage {...warning} />}
    </div>
  );
}

/** Keeps the session of a working person alive and warns before it ends. */
export function SessionEndNotice(): JSX.Element | null {
  return useSession().isAuthenticated ? <SessionEndRegion /> : null;
}
