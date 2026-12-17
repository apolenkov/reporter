"use client";

import type { PeriodStatus } from "@weeklyreport/shared";
import { type JSX, useCallback, useEffect, useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";

export const PUBLISH_REQUIREMENT_HINT = "Publish requires at least one submitted section.";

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
  // The focus hand-off is armed only by `onSuccess`: a failed mutation must not
  // leave a request that a later foreign status change would consume.
  readonly onPublish: (onSuccess: () => void) => void;
  // Reopen unlocks a published period — confirm gate for a destructive action.
  readonly onReopen: (onSuccess: () => void) => void;
  readonly isPending?: boolean;
  readonly canPublish?: boolean;
  readonly publishDisabledReason?: string;
  // Unfinished risks and decisions that publishing leaves out, already worded.
  readonly omittedRecordsNote?: string | undefined;
}

// Published periods expose reopen instead of publish; the confirm state lives
// here because this control only ever mounts on that branch.
function ReopenPeriodControl({
  onReopen,
  isPending,
  takeFocusRequest,
}: {
  readonly onReopen: () => void;
  readonly isPending: boolean;
  readonly takeFocusRequest: () => boolean;
}) {
  const t = useTranslations("adminPeriod");
  const [showReopenDialog, setShowReopenDialog] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  // The Publish button this replaces held focus; hand it to the successor once.
  useEffect(() => {
    if (takeFocusRequest() && focusWasDropped()) buttonRef.current?.focus();
  }, [takeFocusRequest]);

  function handleConfirmReopen() {
    setShowReopenDialog(false);
    onReopen();
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="btn-press inline-flex h-[var(--toolbar-control-h)] items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-transparent px-4 py-1.5 font-[family-name:var(--font-sans)] text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        onClick={() => setShowReopenDialog(true)}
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
        reversible
        onConfirm={handleConfirmReopen}
        onCancel={() => setShowReopenDialog(false)}
      />
    </>
  );
}

// Reopening can be refused (disabled in settings, window expired) and the
// weekly-report read model does not expose that, so no reversibility claim.
function PublishConfirmDialog({
  open,
  pendingCount,
  totalLeads,
  omittedRecordsNote,
  onConfirm,
  onCancel,
}: {
  readonly open: boolean;
  readonly pendingCount: number;
  readonly totalLeads: number;
  readonly omittedRecordsNote: string | undefined;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}) {
  const t = useTranslations("adminPeriod");
  return (
    <ConfirmDeleteDialog
      open={open}
      title={t("publishLock.publishTitle")}
      preview={
        pendingCount > 0
          ? t("publishLock.publishPendingPreview", { pendingCount, totalLeads })
          : t("publishLock.publishAllPreview", { totalLeads })
      }
      subtitle={
        [
          ...(pendingCount > 0 ? [t("publishLock.publishPendingSubtitle")] : []),
          ...(omittedRecordsNote === undefined ? [] : [omittedRecordsNote]),
        ].join(" ") || undefined
      }
      consequence={t("publishLock.publishConsequence")}
      confirmLabel={
        pendingCount > 0 ? t("publishLock.publishAnyway") : t("publishLock.publishAndLock")
      }
      tone="primary"
      showReversibility={false}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}

export function PublishLockButton({
  pendingCount,
  totalLeads,
  periodStatus,
  onPublish,
  onReopen,
  isPending = false,
  canPublish = true,
  publishDisabledReason,
  omittedRecordsNote,
}: PublishLockButtonProps): JSX.Element {
  const t = useTranslations("adminPeriod");
  const resolvedDisabledReason = publishDisabledReason ?? t("publishLock.requirementHint");
  const [showDialog, setShowDialog] = useState(false);
  const publishButtonRef = useRef<HTMLButtonElement>(null);
  const focusPublishRef = useRef(false);
  const focusReopenRef = useRef(false);
  const takeFocusRequest = useCallback(() => {
    const requested = focusReopenRef.current;
    focusReopenRef.current = false;
    return requested;
  }, []);

  // Reopening swaps Reopen period for Publish & lock, which held focus. The
  // button is disabled while nothing is submitted (reopen resets sections to
  // draft), so fall back to the page rather than dropping focus to <body>.
  useEffect(() => {
    if (periodStatus === "published" || !focusPublishRef.current) return;
    focusPublishRef.current = false;
    if (!focusWasDropped()) return;
    const button = publishButtonRef.current;
    if (button && !button.disabled) button.focus();
    else document.getElementById("main-content")?.focus();
  }, [periodStatus]);

  function handleReopen() {
    onReopen(() => {
      focusPublishRef.current = true;
    });
  }

  function handleConfirm() {
    if (!canPublish) return;
    setShowDialog(false);
    onPublish(() => {
      focusReopenRef.current = true;
    });
  }

  // Retire confirmation intent when its submission precondition disappears.
  if (showDialog && !canPublish) setShowDialog(false);

  if (periodStatus === "published") {
    return (
      <ReopenPeriodControl
        onReopen={handleReopen}
        isPending={isPending}
        takeFocusRequest={takeFocusRequest}
      />
    );
  }

  const publishDisabled = isPending || !canPublish;

  return (
    <>
      <button
        ref={publishButtonRef}
        type="button"
        className="btn-press inline-flex h-[var(--toolbar-control-h)] items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--color-brand-accent)] bg-[var(--color-brand-accent)] px-4 py-1.5 font-[family-name:var(--font-sans)] text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
        onClick={() => {
          if (canPublish) setShowDialog(true);
        }}
        disabled={publishDisabled}
        aria-disabled={publishDisabled}
        title={!canPublish ? resolvedDisabledReason : undefined}
      >
        {canPublish ? t("publishLock.publishAndLock") : t("publishLock.nothingToPublish")}
      </button>

      <PublishConfirmDialog
        open={showDialog && canPublish}
        pendingCount={pendingCount}
        totalLeads={totalLeads}
        omittedRecordsNote={omittedRecordsNote}
        onConfirm={handleConfirm}
        onCancel={() => setShowDialog(false)}
      />
    </>
  );
}
