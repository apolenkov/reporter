"use client";

import { CircleAlert } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useIsOnline } from "../../../lib/query/use-is-online";

interface ConfirmationPhase {
  readonly isPending: boolean;
  readonly pendingLabel?: string | undefined;
  // Reason of the last failed attempt, already worded for display.
  readonly failure?: string | undefined;
}

// Labels of the confirm button through one attempt: a failed action offers
// Retry, and a request paused by a lost connection says that it is waiting.
export function useConfirmLabel({
  confirmLabel,
  pendingLabel,
  failure,
}: ConfirmationPhase & { readonly confirmLabel: string }): {
  readonly label: string;
  readonly pending: string;
  readonly widths: readonly string[];
} {
  const t = useTranslations("common");
  const isOnline = useIsOnline();
  const offline = t("confirmation.offlinePending");
  const pending = pendingLabel ?? confirmLabel;
  const retry = t("actions.retry");
  return {
    label: failure ? retry : confirmLabel,
    pending: isOnline ? pending : offline,
    widths: [confirmLabel, pending, offline, retry],
  };
}

// One live region per attempt, so losing the connection mid-request updates it
// in place instead of mounting a second announcement.
function PendingStatus({ pendingLabel }: Pick<ConfirmationPhase, "pendingLabel">) {
  const t = useTranslations("common");
  const isOnline = useIsOnline();
  if (isOnline && !pendingLabel) return null;
  return (
    <p
      role="status"
      aria-live="polite"
      className={
        isOnline
          ? "sr-only"
          : "mt-4 rounded-md border border-[var(--color-border)] bg-[var(--color-surface-hover)] px-3 py-2 text-sm text-[var(--color-foreground)]"
      }
    >
      {isOnline ? pendingLabel : t("confirmation.offline")}
    </p>
  );
}

// What happened to a confirmed action, shown inside its dialog
// (openspec: shared-confirm-delete-dialog).
export function ConfirmationOutcome({
  isPending,
  pendingLabel,
  failure,
}: ConfirmationPhase): JSX.Element | null {
  if (isPending) return <PendingStatus pendingLabel={pendingLabel} />;
  if (!failure) return null;
  return (
    <div
      role="alert"
      className="mt-4 flex items-start gap-2 rounded-md border border-[var(--color-destructive)] px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <CircleAlert
        aria-hidden="true"
        className="mt-0.5 size-4 shrink-0 text-[var(--color-destructive)]"
      />
      <p className="min-w-0 break-words">{failure}</p>
    </div>
  );
}
