"use client";

import type { PeriodStatus, PublicationReadiness } from "@weeklyreport/shared";
import {
  type ComponentProps,
  type JSX,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";
import { PublishConfirmDialog } from "../dialogs/publish-confirm-dialog";

// A hand-off may only take focus the replaced control dropped. Focus the
// reviewer moved while the status flip was pending stays where they put it.
function focusWasDropped(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body;
}

interface PublishLockButtonProps {
  readonly pendingCount: number;
  readonly totalLeads: number;
  readonly periodStatus: PeriodStatus;
  // `onSuccess` closes the dialog and arms the focus hand-off: a failed mutation
  // keeps the dialog and must not leave a request that a later foreign status
  // change would consume.
  readonly onPublish: (onSuccess: () => void) => void;
  // Reopen unlocks a published period — confirm gate for a destructive action.
  readonly onReopen: (onSuccess: () => void) => void;
  readonly isPending?: boolean;
  // Reason of the last refused publish or reopen, shown in its dialog.
  readonly failure?: string | undefined;
  readonly onClearFailure?: (() => void) | undefined;
  readonly canPublish?: boolean;
  readonly publishDisabledReason?: string;
  readonly periodLabel?: string | undefined;
  readonly readiness?: PublicationReadiness | undefined;
  // Unfinished risks and decisions that publishing leaves out, already worded.
  readonly omittedRecordsNote?: string | undefined;
}

// Published periods expose reopen instead of publish; the confirm state lives
// here because this control only ever mounts on that branch.
function ReopenPeriodControl({
  onReopen,
  isPending,
  failure,
  onClearFailure,
  takeFocusRequest,
}: {
  readonly onReopen: (onSuccess: () => void) => void;
  readonly isPending: boolean;
  readonly failure: string | undefined;
  readonly onClearFailure: (() => void) | undefined;
  readonly takeFocusRequest: () => boolean;
}) {
  const t = useTranslations("adminPeriod");
  const [showReopenDialog, setShowReopenDialog] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // The Publish button this replaces held focus; hand it to the successor once,
  // after the answer has settled: a disabled button cannot take focus.
  useEffect(() => {
    if (!isPending && takeFocusRequest() && focusWasDropped()) buttonRef.current?.focus();
  }, [isPending, takeFocusRequest]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="btn-press inline-flex h-[var(--toolbar-control-h)] items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-transparent px-4 py-1.5 font-[family-name:var(--font-sans)] text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        onClick={() => {
          onClearFailure?.();
          setShowReopenDialog(true);
        }}
        disabled={isPending}
        aria-label={t("publishLock.reopenButton")}
      >
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          stroke="currentColor"
          fill="none"
          strokeWidth={2}
          aria-hidden="true"
        >
          <path d="M3 12a9 9 0 0 1 15-6.7L21 8" />
          <path d="M21 3v5h-5" />
          <path d="M21 12a9 9 0 0 1-15 6.7L3 16" />
          <path d="M3 21v-5h5" />
        </svg>
        {t("publishLock.reopenButton")}
      </button>

      <ConfirmDeleteDialog
        open={showReopenDialog}
        title={t("publishLock.reopenTitle")}
        preview={t("publishLock.reopenPreview")}
        subtitle={t("publishLock.reopenSubtitle")}
        consequence={t("publishLock.reopenConsequence")}
        confirmLabel={t("publishLock.reopenConfirm")}
        showReversibility={false}
        pendingLabel={t("confirm.reopenPending")}
        isPending={isPending}
        failure={failure}
        onConfirm={() => onReopen(() => setShowReopenDialog(false))}
        onCancel={() => {
          setShowReopenDialog(false);
          onClearFailure?.();
        }}
      />
    </>
  );
}

// Publishing and reopening swap one button for the other. Each hand-off is armed
// by its own success and gives the focus the replaced button held to the new one.
function useFocusHandOff(periodStatus: PeriodStatus, canPublish: boolean) {
  const publishButtonRef = useRef<HTMLButtonElement>(null);
  const focusPublishRef = useRef(false);
  const focusReopenRef = useRef(false);
  const takeReopenRequest = useCallback(() => {
    const requested = focusReopenRef.current;
    focusReopenRef.current = false;
    return requested;
  }, []);
  const armPublish = useCallback(() => {
    focusPublishRef.current = true;
  }, []);
  const armReopen = useCallback(() => {
    focusReopenRef.current = true;
  }, []);

  // There is nothing to publish until a section is submitted again (reopen
  // resets sections to draft), so the page takes focus instead of <body>.
  useEffect(() => {
    if (periodStatus === "published" || !focusPublishRef.current) return;
    focusPublishRef.current = false;
    if (!focusWasDropped()) return;
    if (canPublish) publishButtonRef.current?.focus();
    else document.getElementById("main-content")?.focus();
  }, [canPublish, periodStatus]);

  return { publishButtonRef, takeReopenRequest, armPublish, armReopen };
}

// The page already holds every number the dialog names, so it never loads.
function readyState({
  pendingCount,
  totalLeads,
  readiness,
  omittedRecordsNote,
}: Pick<
  PublishLockButtonProps,
  "pendingCount" | "totalLeads" | "readiness" | "omittedRecordsNote"
>): ComponentProps<typeof PublishConfirmDialog>["state"] {
  return {
    status: "ready",
    facts: {
      submitted: totalLeads - pendingCount,
      total: totalLeads,
      readiness,
      omittedRecordsNote,
    },
  };
}

// Not natively disabled while ineligible: focus returns here when eligibility
// is lost under an open confirmation.
function PublishTrigger({
  buttonRef,
  canPublish,
  isPending,
  disabledReason,
  onOpen,
}: {
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly canPublish: boolean;
  readonly isPending: boolean;
  readonly disabledReason: string | undefined;
  readonly onOpen: () => void;
}) {
  const t = useTranslations("adminPeriod");
  return (
    <button
      ref={buttonRef}
      type="button"
      className="btn-press inline-flex h-[var(--toolbar-control-h)] items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--color-brand-accent)] bg-[var(--color-brand-accent)] px-4 py-1.5 font-[family-name:var(--font-sans)] text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-[var(--color-brand-accent)]"
      onClick={() => {
        if (canPublish) onOpen();
      }}
      disabled={isPending}
      aria-disabled={isPending || !canPublish}
      title={canPublish ? undefined : (disabledReason ?? t("publishLock.requirementHint"))}
    >
      {canPublish ? t("publishLock.publishAndLock") : t("publishLock.nothingToPublish")}
    </button>
  );
}

export function PublishLockButton({
  pendingCount,
  totalLeads,
  periodStatus,
  onPublish,
  onReopen,
  isPending = false,
  failure,
  onClearFailure,
  canPublish = true,
  publishDisabledReason,
  periodLabel,
  readiness,
  omittedRecordsNote,
}: PublishLockButtonProps): JSX.Element {
  const [showDialog, setShowDialog] = useState(false);
  const { publishButtonRef, takeReopenRequest, armPublish, armReopen } = useFocusHandOff(
    periodStatus,
    canPublish,
  );

  const canConfirm = canPublish && periodStatus !== "published";

  function handleConfirm() {
    if (!canConfirm) return;
    onPublish(() => {
      setShowDialog(false);
      armReopen();
    });
  }

  function handleCancel() {
    setShowDialog(false);
    onClearFailure?.();
    if (periodStatus === "published") armReopen();
  }

  // Retire confirmation intent when nothing is left to publish: eligibility is
  // lost or someone else published. A request already sent keeps its dialog
  // until the server answers, and a refusal until the reader closes it.
  if (showDialog && !canConfirm && !isPending && failure === undefined) setShowDialog(false);

  if (periodStatus === "published" && !showDialog) {
    return (
      <ReopenPeriodControl
        onReopen={(onSuccess) =>
          onReopen(() => {
            onSuccess();
            armPublish();
          })
        }
        isPending={isPending}
        failure={failure}
        onClearFailure={onClearFailure}
        takeFocusRequest={takeReopenRequest}
      />
    );
  }

  return (
    <>
      <PublishTrigger
        buttonRef={publishButtonRef}
        canPublish={canPublish}
        isPending={isPending}
        disabledReason={publishDisabledReason}
        onOpen={() => {
          onClearFailure?.();
          setShowDialog(true);
        }}
      />

      <PublishConfirmDialog
        open={showDialog}
        periodLabel={periodLabel}
        state={readyState({ pendingCount, totalLeads, readiness, omittedRecordsNote })}
        isPending={isPending}
        failure={failure}
        canConfirm={canConfirm}
        onConfirm={handleConfirm}
        onCancel={handleCancel}
      />
    </>
  );
}
