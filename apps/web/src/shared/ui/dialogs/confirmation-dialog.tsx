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
import { type JSX, useLayoutEffect, useRef, useState } from "react";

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
  readonly restoreFocusFallbackRef?: React.RefObject<HTMLElement | null> | undefined;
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

interface DialogActionsProps {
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
}

function DialogActions({ cancelRef, ...props }: DialogActionsProps) {
  const { isPending, confirmDisabled = false } = props;
  const confirm = useConfirmLabel(props);
  return (
    <DialogFooter className="grid auto-rows-fr grid-cols-1 [overflow-wrap:anywhere] sm:grid-cols-2">
      <Button
        ref={cancelRef}
        type="button"
        variant="outline"
        onClick={props.onClose}
        disabled={isPending}
      >
        {props.cancelLabel}
      </Button>
      <Button
        type="button"
        variant={props.confirmVariant}
        data-interaction-effect="mutation-required"
        onClick={props.onConfirm}
        disabled={isPending || confirmDisabled}
        busy={isPending}
        pendingLabel={confirm.pending}
        reserveLabels={confirm.widths}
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

function useConfirmationScroll() {
  const bodyRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(false);

  useLayoutEffect(() => {
    const body = bodyRef.current;
    const content = contentRef.current;
    if (!body || !content) return;
    const measure = (): void => {
      setOverflow(body.scrollHeight > body.clientHeight);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    observer.observe(content);
    return () => {
      observer.disconnect();
    };
  }, []);

  return { bodyRef, contentRef, overflow };
}

function ConfirmationBody({ title, description, children, ...actions }: ConfirmationBodyProps) {
  const { bodyRef, contentRef, overflow } = useConfirmationScroll();
  return (
    <>
      <DialogBody
        ref={bodyRef}
        className="pt-5"
        tabIndex={overflow ? 0 : undefined}
        role={overflow ? "region" : undefined}
        aria-label={overflow ? title : undefined}
      >
        <div ref={contentRef}>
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
        </div>
      </DialogBody>
      <DialogActions {...actions} />
    </>
  );
}

interface ConfirmationPanelProps {
  readonly dialog: ConfirmationDialogProps;
  readonly isPending: boolean;
  readonly cancelRef: React.RefObject<HTMLButtonElement | null>;
  readonly children: React.ReactNode;
}

function ConfirmationPanel({ dialog, isPending, cancelRef, children }: ConfirmationPanelProps) {
  const panelRef = usePendingFocusPark(isPending);
  const portalTarget = usePortalTarget();
  return (
    <DialogContent
      ref={panelRef}
      size="sm"
      pending={isPending}
      showCloseButton={false}
      overlayTestId={dialog.testId}
      portalContainer={portalTarget}
      initialFocusRef={isPending ? undefined : (dialog.initialFocusRef ?? cancelRef)}
      restoreFocusRef={dialog.restoreFocusRef}
      restoreFocusFallbackRef={dialog.restoreFocusFallbackRef}
      role="alertdialog"
      aria-label={dialog.title}
    >
      {children}
    </DialogContent>
  );
}

interface ConfirmationContentProps {
  readonly dialog: ConfirmationDialogProps;
  readonly isPending: boolean;
  readonly cancelRef: React.RefObject<HTMLButtonElement | null>;
  readonly onClose: () => void;
}

function ConfirmationContent({ dialog, isPending, cancelRef, onClose }: ConfirmationContentProps) {
  const t = useTranslations("common");
  const variant = dialog.variant === "destructive" ? "destructive" : "default";
  return (
    <ConfirmationBody
      title={dialog.title}
      description={dialog.description}
      onClose={onClose}
      onConfirm={isPending ? () => undefined : dialog.onConfirm}
      confirmLabel={dialog.confirmLabel ?? t("actions.confirm")}
      pendingLabel={dialog.pendingLabel}
      cancelLabel={dialog.cancelLabel ?? t("actions.cancel")}
      confirmVariant={dialog.confirmVariant ?? variant}
      isPending={isPending}
      failure={dialog.failure}
      confirmDisabled={dialog.confirmDisabled}
      cancelRef={cancelRef}
    >
      {dialog.children}
    </ConfirmationBody>
  );
}

export function ConfirmationDialog(props: ConfirmationDialogProps): JSX.Element {
  const { open, onClose, isPending = false } = props;
  const cancelRef = useRef<HTMLButtonElement>(null);

  // While the action is in flight the dialog stays put: Escape and backdrop
  // dismissal are suppressed so the submit cannot be abandoned mid-flight.
  const guardedClose = isPending ? () => undefined : onClose;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) guardedClose();
      }}
    >
      <ConfirmationPanel dialog={props} isPending={isPending} cancelRef={cancelRef}>
        <ConfirmationContent
          dialog={props}
          isPending={isPending}
          cancelRef={cancelRef}
          onClose={guardedClose}
        />
      </ConfirmationPanel>
    </Dialog>
  );
}
