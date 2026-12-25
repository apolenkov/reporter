"use client";

import { type ComponentProps, type JSX, useEffect, useState } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { ConfirmationDialog } from "../../../../../../shared/ui/dialogs/confirmation-dialog";
import type * as leadFormDialogs from "../lead-form-dialogs/lead-form-dialogs";

type LeadFormDialogsModule = typeof leadFormDialogs;
type LeadFormDialogsProps = ComponentProps<typeof leadFormDialogs.LeadFormDialogs>;
type LeadFormDialogsSignalCursors = leadFormDialogs.LeadFormDialogsSignalCursors;

const loaderState: { promise?: Promise<LeadFormDialogsModule> } = {};

function loadDialogs(): Promise<LeadFormDialogsModule> {
  loaderState.promise ??= import("../lead-form-dialogs/lead-form-dialogs").catch(
    (error: unknown) => {
      delete loaderState.promise;
      throw error;
    },
  );
  return loaderState.promise;
}

/** Starts fetching the dialog chunk without rendering or opening any dialog. */
export function preloadLeadFormDialogs(): void {
  if (typeof window === "undefined") return;
  // A failed early fetch is not an error yet: opening the dialog tries again.
  loadDialogs().catch(() => undefined);
}

interface DialogsLoad {
  readonly loaded: LeadFormDialogsModule | null;
  readonly failed: boolean;
  /** Clears the failure; a dialog that is still wanted is fetched again. */
  readonly startOver: () => void;
}

/**
 * Fetches the dialogs once one is asked for. `React.lazy` would remember a failed
 * fetch and replace the page with an error screen; here every request can fail
 * and start again while the page stays. The window steps aside during a retry:
 * a slow download must not lock the page, and focus returns to the pressed button.
 */
function useDialogsLoad(needed: boolean): DialogsLoad {
  const [loaded, setLoaded] = useState<LeadFormDialogsModule | null>(null);
  const [failed, setFailed] = useState(false);
  const loading = needed && loaded === null && !failed;
  useEffect(() => {
    if (!loading) return;
    const mounted = new AbortController();
    loadDialogs().then(
      (module) => {
        if (!mounted.signal.aborted) setLoaded(module);
      },
      () => {
        if (!mounted.signal.aborted) setFailed(true);
      },
    );
    return () => {
      mounted.abort();
    };
  }, [loading]);
  return {
    loaded,
    failed,
    startOver: () => {
      setFailed(false);
    },
  };
}

function signalCursorsAt(quickAdd: LeadFormDialogsProps["quickAdd"]): LeadFormDialogsSignalCursors {
  return {
    risks: { current: quickAdd.risksAddSignal },
    decisions: { current: quickAdd.decisionsAddSignal },
    riskPrefill: { current: quickAdd.riskPrefill?.signal ?? 0 },
  };
}

/** Withdraws the dialog that never opened, so that the next press asks for it anew. */
function cancelPendingDialogs({ quickAdd, writeActions }: LeadFormDialogsProps): void {
  if (quickAdd.quickAddItem !== null) quickAdd.onQuickAddCancel();
  if (writeActions.showSubmitConfirm) writeActions.cancelSubmit();
  if (writeActions.showReopenDialog) writeActions.closeReopenDialog();
  if (writeActions.showRevokeDialog) writeActions.cancelRevoke();
  if (writeActions.pendingFillFrom) writeActions.cancelPendingFillFrom();
}

function pendingSlideSignal(
  isSlidesMode: boolean,
  quickAdd: LeadFormDialogsProps["quickAdd"],
  cursors: LeadFormDialogsSignalCursors,
): boolean {
  if (!isSlidesMode) return false;
  return (
    quickAdd.risksAddSignal > cursors.risks.current ||
    quickAdd.decisionsAddSignal > cursors.decisions.current ||
    (quickAdd.riskPrefill?.signal ?? 0) > cursors.riskPrefill.current
  );
}

function pendingDialog(
  props: LeadFormDialogsProps,
  cursors: LeadFormDialogsSignalCursors,
): boolean {
  const { quickAdd, writeActions } = props;
  return (
    quickAdd.quickAddItem !== null ||
    writeActions.showSubmitConfirm ||
    writeActions.showReopenDialog ||
    writeActions.showRevokeDialog ||
    writeActions.pendingFillFrom ||
    pendingSlideSignal(props.isSlidesMode, quickAdd, cursors)
  );
}

function LeadFormDialogsLazyHost(props: LeadFormDialogsProps): JSX.Element | null {
  const t = useTranslations("leadHeader");
  const tc = useTranslations("common");
  const [cursors, setCursors] = useState(() => signalCursorsAt(props.quickAdd));
  const pending = pendingDialog(props, cursors);
  const { loaded, failed, startOver } = useDialogsLoad(pending);
  if (loaded) return <loaded.LeadFormDialogs {...props} signalCursors={cursors} />;
  return (
    <ConfirmationDialog
      open={pending && failed}
      title={t("dialogs.notLoadedTitle")}
      description={t("dialogs.notLoadedDescription")}
      confirmLabel={tc("actions.retry")}
      cancelLabel={tc("actions.close")}
      onConfirm={startOver}
      onClose={() => {
        cancelPendingDialogs(props);
        setCursors(signalCursorsAt(props.quickAdd));
        startOver();
      }}
    />
  );
}

export function LeadFormDialogsLazy(props: LeadFormDialogsProps): JSX.Element | null {
  // Signals seen while outside Slides belong to section dialogs; remounting on
  // a mode switch seeds the cursors with the current counters so none replay.
  return <LeadFormDialogsLazyHost key={props.isSlidesMode ? "slides" : "edit"} {...props} />;
}
