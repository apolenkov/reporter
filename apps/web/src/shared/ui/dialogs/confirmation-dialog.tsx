"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@weeklyreport/ui/components/ui/dialog";
import { LoaderCircle } from "lucide-react";
import { type JSX, useRef } from "react";

import { useTranslations } from "../../../i18n/provider";
import {
  ConfirmationOutcome,
  useConfirmLabel,
} from "./use-pending-focus-park/confirmation-outcome";
import { usePendingFocusPark } from "./use-pending-focus-park/use-pending-focus-park";

type ConfirmationDialogVariant = "default" | "destructive";

interface ConfirmationDialogProps {
  readonly open: boolean;
  readonly restoreFocusRef?: React.RefObject<HTMLElement | null>;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly title: string;
  readonly description: React.ReactNode;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  // Shown with a spinner in place of confirmLabel while isPending.
  readonly pendingLabel?: string | undefined;
  readonly variant?: ConfirmationDialogVariant;
  readonly isPending?: boolean;
  // Reason of the last failed attempt; the confirm action becomes Retry.
  readonly failure?: string | undefined;
  // The host cannot act yet, for example while the shown facts still load.
  readonly confirmDisabled?: boolean | undefined;
  readonly testId?: string;
  readonly children?: React.ReactNode;
}

function DialogActions({
  onClose,
  onConfirm,
  confirmLabel,
  pendingLabel,
  cancelLabel,
  isDestructive,
  isPending,
  failure,
  confirmDisabled = false,
  cancelRef,
}: {
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly confirmLabel: string;
  readonly pendingLabel?: string | undefined;
  readonly cancelLabel: string;
  readonly isDestructive: boolean;
  readonly isPending: boolean;
  readonly failure?: string | undefined;
  readonly confirmDisabled?: boolean | undefined;
  readonly cancelRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const confirm = useConfirmLabel({ confirmLabel, isPending, pendingLabel, failure });
  return (
    <div className="mt-6 flex flex-wrap justify-end gap-3">
      <button
        ref={cancelRef}
        type="button"
        onClick={onClose}
        disabled={isPending}
        className="btn-press inline-flex items-center justify-center max-md:min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] border border-[var(--color-muted)] bg-transparent px-4 py-2 font-[family-name:var(--font-sans)] text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50"
      >
        {cancelLabel}
      </button>
      <button
        type="button"
        data-interaction-effect="mutation-required"
        onClick={onConfirm}
        disabled={isPending || confirmDisabled}
        aria-busy={isPending || undefined}
        className={`btn-press inline-flex items-center justify-center gap-2 max-md:min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] px-4 py-2 font-[family-name:var(--font-sans)] text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
          isDestructive
            ? "bg-[var(--color-destructive)] text-[var(--color-destructive-foreground)] hover:bg-destructive/90"
            : "bg-[var(--color-brand-accent)] text-[var(--color-primary-foreground)] hover:bg-[var(--color-primary)]"
        }`}
      >
        {confirm.showSpinner ? (
          <LoaderCircle
            aria-hidden="true"
            className="size-4 animate-spin motion-reduce:animate-none"
          />
        ) : null}
        {confirm.label}
      </button>
    </div>
  );
}

type ConfirmationBodyProps = Omit<ConfirmationDialogProps, "open" | "testId" | "variant"> & {
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly isDestructive: boolean;
  readonly isPending: boolean;
  readonly cancelRef: React.RefObject<HTMLButtonElement | null>;
};

function ConfirmationBody({ title, description, children, ...actions }: ConfirmationBodyProps) {
  return (
    <>
      <DialogTitle asChild>
        <h3 className="font-[family-name:var(--font-sans)] text-lg font-semibold text-[var(--color-foreground)]">
          {title}
        </h3>
      </DialogTitle>
      <DialogDescription asChild>
        <div className="mt-2 text-sm text-[var(--color-muted-foreground)]">{description}</div>
      </DialogDescription>

      {children && <div className="mt-3">{children}</div>}

      <ConfirmationOutcome
        isPending={actions.isPending}
        pendingLabel={actions.pendingLabel}
        failure={actions.failure}
      />
      <DialogActions {...actions} />
    </>
  );
}

export function ConfirmationDialog({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  pendingLabel,
  cancelLabel,
  variant = "default",
  isPending = false,
  failure,
  confirmDisabled,
  testId,
  restoreFocusRef,
  children,
}: ConfirmationDialogProps): JSX.Element {
  const t = useTranslations("common");
  const resolvedConfirmLabel = confirmLabel ?? t("actions.confirm");
  const resolvedCancelLabel = cancelLabel ?? t("actions.cancel");
  const cancelRef = useRef<HTMLButtonElement>(null);
  const panelRef = usePendingFocusPark(isPending);

  // While the action is in flight the dialog stays put: Escape and backdrop
  // dismissal are suppressed so the submit cannot be abandoned mid-flight.
  const guardedClose = isPending ? () => undefined : onClose;
  const guardedConfirm = isPending ? () => undefined : onConfirm;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) guardedClose();
      }}
    >
      <DialogContent
        ref={panelRef}
        showCloseButton={false}
        className="animate-scale-in z-[var(--layer-dialog)] block max-h-[calc(100dvh-2rem)] w-full max-w-[calc(100%-2rem)] overflow-y-auto overscroll-contain rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-popover)] p-6 shadow-xl sm:max-w-md"
        overlayClassName="z-[var(--layer-dialog)] bg-[var(--color-overlay)]"
        overlayTestId={testId}
        initialFocusRef={isPending ? undefined : cancelRef}
        restoreFocusRef={restoreFocusRef}
        restoreFocusToPrevious={true}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        onEscapeKeyDown={(event) => {
          if (isPending) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (isPending) event.preventDefault();
        }}
      >
        <ConfirmationBody
          title={title}
          description={description}
          onClose={guardedClose}
          onConfirm={guardedConfirm}
          confirmLabel={resolvedConfirmLabel}
          pendingLabel={pendingLabel}
          cancelLabel={resolvedCancelLabel}
          isDestructive={variant === "destructive"}
          isPending={isPending}
          failure={failure}
          confirmDisabled={confirmDisabled}
          cancelRef={cancelRef}
        >
          {children}
        </ConfirmationBody>
      </DialogContent>
    </Dialog>
  );
}
