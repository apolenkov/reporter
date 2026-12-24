"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type RefObject, useEffect, useRef, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmDeleteDialog } from "../../../../shared/ui/dialogs/confirm-delete-dialog";

// A hand-off may only take focus the replaced control dropped. Focus the
// reviewer moved while the status flip was pending stays where they put it.
export function focusWasDropped(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body;
}

interface ReopenPeriodControlProps {
  readonly onReopen: (onSuccess: () => void) => void;
  readonly isPending: boolean;
  readonly failure: string | undefined;
  readonly onClearFailure: (() => void) | undefined;
  readonly takeFocusRequest: () => boolean;
}

// The Publish button this replaces held focus; hand it to the successor once,
// after the answer has settled: a disabled button cannot take focus.
function useInheritedFocus(
  isPending: boolean,
  takeFocusRequest: () => boolean,
): RefObject<HTMLButtonElement | null> {
  const buttonRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isPending && takeFocusRequest() && focusWasDropped()) buttonRef.current?.focus();
  }, [isPending, takeFocusRequest]);
  return buttonRef;
}

function ReopenIcon(): JSX.Element {
  return (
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
  );
}

interface ReopenConfirmProps {
  readonly open: boolean;
  readonly isPending: boolean;
  readonly failure: string | undefined;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

function ReopenConfirm({ open, isPending, failure, onConfirm, onCancel }: ReopenConfirmProps) {
  const t = useTranslations("periodActions");
  return (
    <ConfirmDeleteDialog
      open={open}
      title={t("publishLock.reopenTitle")}
      preview={t("publishLock.reopenPreview")}
      subtitle={t("publishLock.reopenSubtitle")}
      consequence={t("publishLock.reopenConsequence")}
      confirmLabel={t("publishLock.reopenConfirm")}
      showReversibility={false}
      tone="primary"
      pendingLabel={t("confirm.reopenPending")}
      isPending={isPending}
      failure={failure}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  );
}

interface ReopenButtonProps {
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly disabled: boolean;
  readonly onClick: () => void;
}

function ReopenButton({ buttonRef, disabled, onClick }: ReopenButtonProps) {
  const t = useTranslations("periodActions");
  return (
    <Button
      ref={buttonRef}
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={disabled}
      aria-label={t("publishLock.reopenButton")}
    >
      <ReopenIcon />
      {t("publishLock.reopenButton")}
    </Button>
  );
}

function useReopenConfirmation(
  onReopen: ReopenPeriodControlProps["onReopen"],
  onClearFailure: (() => void) | undefined,
) {
  const [open, setOpen] = useState(false);
  const show = () => {
    onClearFailure?.();
    setOpen(true);
  };
  const confirm = () => {
    onReopen(() => {
      setOpen(false);
    });
  };
  const cancel = () => {
    setOpen(false);
    onClearFailure?.();
  };
  return { open, show, confirm, cancel };
}

// Published periods expose reopen instead of publish; the confirm state lives
// here because this control only ever mounts on that branch.
export function ReopenPeriodControl(props: ReopenPeriodControlProps): JSX.Element {
  const { onReopen, isPending, failure, onClearFailure, takeFocusRequest } = props;
  const dialog = useReopenConfirmation(onReopen, onClearFailure);
  const buttonRef = useInheritedFocus(isPending, takeFocusRequest);

  return (
    <>
      <ReopenButton buttonRef={buttonRef} disabled={isPending} onClick={dialog.show} />

      <ReopenConfirm
        open={dialog.open}
        isPending={isPending}
        failure={failure}
        onConfirm={dialog.confirm}
        onCancel={dialog.cancel}
      />
    </>
  );
}
