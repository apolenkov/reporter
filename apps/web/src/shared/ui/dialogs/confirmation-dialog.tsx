"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@weeklyreport/ui/components/ui/dialog";
import { type JSX, useRef } from "react";

import { useTranslations } from "../../../i18n/provider";
import { usePortalTarget } from "./document-body-portal";
import {
  ConfirmationOutcome,
  useConfirmLabel,
} from "./use-pending-focus-park/confirmation-outcome";
import { usePendingFocusPark } from "./use-pending-focus-park/use-pending-focus-park";

type ConfirmationDialogVariant = "default" | "destructive";
type ConfirmationActionVariant = "default" | "outline" | "destructive";

interface ConfirmationDialogProps {
  readonly open: boolean;
  readonly restoreFocusRef?: React.RefObject<HTMLElement | null>;
  // Overrides the default initial focus on Cancel (for a safer primary action).
  readonly initialFocusRef?: React.RefObject<HTMLElement | null> | undefined;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly title: string;
  readonly description: React.ReactNode;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  // Shown with a spinner in place of confirmLabel while isPending.
  readonly pendingLabel?: string | undefined;
  readonly variant?: ConfirmationDialogVariant;
  // Lowers the confirm action below another primary action in the body.
  readonly confirmVariant?: Exclude<ConfirmationActionVariant, "destructive"> | undefined;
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
  confirmVariant,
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
  readonly confirmVariant: ConfirmationActionVariant;
  readonly isPending: boolean;
  readonly failure?: string | undefined;
  readonly confirmDisabled?: boolean | undefined;
  readonly cancelRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const confirm = useConfirmLabel({ confirmLabel, isPending, pendingLabel, failure });
  return (
    <DialogFooter>
      <Button
        ref={cancelRef}
        type="button"
        variant="outline"
        onClick={onClose}
        disabled={isPending}
      >
        {cancelLabel}
      </Button>
      <Button
        type="button"
        variant={confirmVariant}
        data-interaction-effect="mutation-required"
        onClick={onConfirm}
        disabled={isPending || confirmDisabled}
        busy={isPending}
      >
        {confirm.label}
      </Button>
    </DialogFooter>
  );
}

type ConfirmationBodyProps = Omit<
  ConfirmationDialogProps,
  "open" | "testId" | "variant" | "initialFocusRef" | "confirmVariant"
> & {
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly confirmVariant: ConfirmationActionVariant;
  readonly isPending: boolean;
  readonly cancelRef: React.RefObject<HTMLButtonElement | null>;
};

function ConfirmationBody({ title, description, children, ...actions }: ConfirmationBodyProps) {
  return (
    <>
      <DialogBody className="pt-5">
        <DialogTitle asChild>
          <h3>{title}</h3>
        </DialogTitle>
        <DialogDescription asChild>
          <div className="mt-2">{description}</div>
        </DialogDescription>
        {children && <div className="mt-3">{children}</div>}
        <ConfirmationOutcome
          isPending={actions.isPending}
          pendingLabel={actions.pendingLabel}
          failure={actions.failure}
        />
      </DialogBody>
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
  confirmVariant,
  variant = "default",
  isPending = false,
  failure,
  confirmDisabled,
  testId,
  restoreFocusRef,
  initialFocusRef,
  children,
}: ConfirmationDialogProps): JSX.Element {
  const t = useTranslations("common");
  const resolvedConfirmLabel = confirmLabel ?? t("actions.confirm");
  const resolvedCancelLabel = cancelLabel ?? t("actions.cancel");
  const resolvedConfirmVariant: ConfirmationActionVariant =
    confirmVariant ?? (variant === "destructive" ? "destructive" : "default");
  const cancelRef = useRef<HTMLButtonElement>(null);
  const panelRef = usePendingFocusPark(isPending);
  const portalTarget = usePortalTarget();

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
        size="sm"
        pending={isPending}
        showCloseButton={false}
        overlayTestId={testId}
        portalContainer={portalTarget}
        initialFocusRef={isPending ? undefined : (initialFocusRef ?? cancelRef)}
        restoreFocusRef={restoreFocusRef}
        role="alertdialog"
        aria-label={title}
      >
        <ConfirmationBody
          title={title}
          description={description}
          onClose={guardedClose}
          onConfirm={guardedConfirm}
          confirmLabel={resolvedConfirmLabel}
          pendingLabel={pendingLabel}
          cancelLabel={resolvedCancelLabel}
          confirmVariant={resolvedConfirmVariant}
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
