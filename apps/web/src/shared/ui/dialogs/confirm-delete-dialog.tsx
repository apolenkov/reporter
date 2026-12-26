"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
} from "@weeklyreport/ui/components/ui/dialog";
import { type JSX, type RefObject, useEffect, useRef } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ConfirmDeleteBody } from "./confirm-delete-body";
import { usePortalTarget } from "./document-body-portal";
import {
  ConfirmationOutcome,
  useConfirmLabel,
} from "./use-pending-focus-park/confirmation-outcome";
import { usePendingFocusPark } from "./use-pending-focus-park/use-pending-focus-park";

interface ConfirmDeleteDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly preview: string;
  readonly subtitle?: string | undefined;
  readonly consequence?: string | undefined;
  readonly confirmLabel?: string | undefined;
  readonly reversible?: boolean | undefined;
  // false drops the reversibility footnote when the client cannot know it.
  readonly showReversibility?: boolean | undefined;
  readonly tone?: "destructive" | "primary" | undefined;
  readonly isPending?: boolean | undefined;
  // Shown with a spinner in place of confirmLabel while isPending.
  readonly pendingLabel?: string | undefined;
  // Reason of the last failed attempt; the confirm action becomes Retry.
  readonly failure?: string | undefined;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  readonly triggerRef?: RefObject<HTMLElement | null> | undefined;
  // Used on close only when the trigger and the previously focused element are
  // both gone (C5246); a stable container keeps focus off <body>.
  readonly restoreFocusFallbackRef?: RefObject<HTMLElement | null> | undefined;
}

interface GuardedConfirmRequest {
  readonly open: boolean;
  readonly isPending: boolean | undefined;
  readonly failure: string | undefined;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

function useGuardedConfirm({
  open,
  isPending,
  failure,
  onConfirm,
  onCancel,
}: GuardedConfirmRequest) {
  const pending = isPending === true;
  // C5240: a host that reports isPending runs the pending protocol, so the first
  // confirm is spent; a host that leaves it out keeps confirming every time.
  const confirmIsOneShot = isPending !== undefined;
  const confirmSpent = useRef(false);
  useEffect(() => {
    // A new pending phase, a failure or a reopened dialog re-arms the confirm.
    if (pending || failure || !open) confirmSpent.current = false;
  }, [open, pending, failure]);
  const guardedCancel = pending ? () => undefined : onCancel;
  const guardedConfirm = () => {
    if (pending || (confirmIsOneShot && confirmSpent.current)) return;
    confirmSpent.current = true;
    onConfirm();
  };
  return { pending, guardedCancel, guardedConfirm };
}

// Initial focus lands on Cancel (least-destructive action) so a reflexive Enter
// never deletes. Portal escapes overflow:hidden ancestors.
export function ConfirmDeleteDialog({
  open,
  isPending,
  failure,
  onConfirm,
  onCancel,
  ...contentProps
}: ConfirmDeleteDialogProps): JSX.Element {
  const request = { open, isPending, failure, onConfirm, onCancel };
  const { pending, guardedCancel, guardedConfirm } = useGuardedConfirm(request);
  const portalTarget = usePortalTarget();

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) guardedCancel();
      }}
    >
      <ConfirmDeleteContent
        {...contentProps}
        portalContainer={portalTarget}
        isPending={pending}
        failure={failure}
        onConfirm={guardedConfirm}
        onCancel={guardedCancel}
      />
    </Dialog>
  );
}

interface ConfirmDeleteContentProps extends Omit<
  ConfirmDeleteDialogProps,
  "open" | "onConfirm" | "onCancel"
> {
  readonly isPending: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
  readonly portalContainer?: HTMLElement | null | undefined;
}

function ConfirmDeleteContent(props: ConfirmDeleteContentProps) {
  const { isPending, pendingLabel, failure, tone = "destructive" } = props;
  const cancelRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = usePendingFocusPark(isPending);
  return (
    <DialogContent
      ref={panelRef}
      portalContainer={props.portalContainer}
      size="sm"
      pending={isPending}
      showCloseButton={false}
      initialFocusRef={isPending ? undefined : cancelRef}
      restoreFocusRef={props.triggerRef}
      restoreFocusFallbackRef={props.restoreFocusFallbackRef}
      role="alertdialog"
    >
      <ConfirmDeleteMessage content={props} tone={tone} />
      <ConfirmDeleteActions
        cancelRef={cancelRef}
        confirmLabel={props.confirmLabel}
        tone={tone}
        isPending={isPending}
        pendingLabel={pendingLabel}
        failure={failure}
        onConfirm={props.onConfirm}
        onCancel={props.onCancel}
      />
    </DialogContent>
  );
}

function ConfirmDeleteMessage({
  content,
  tone,
}: {
  readonly content: ConfirmDeleteContentProps;
  readonly tone: "destructive" | "primary";
}) {
  return (
    <DialogBody className="pt-5">
      <ConfirmDeleteBody
        title={content.title}
        preview={content.preview}
        subtitle={content.subtitle}
        consequence={content.consequence}
        reversible={content.reversible ?? false}
        showReversibility={content.showReversibility ?? true}
        tone={tone}
      />
      <ConfirmationOutcome
        isPending={content.isPending}
        pendingLabel={content.pendingLabel}
        failure={content.failure}
      />
    </DialogBody>
  );
}

interface ConfirmDeleteActionsProps {
  readonly cancelRef: RefObject<HTMLButtonElement | null>;
  readonly confirmLabel: string | undefined;
  readonly tone: "destructive" | "primary";
  readonly isPending: boolean;
  readonly pendingLabel?: string | undefined;
  readonly failure?: string | undefined;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

function useDeleteActionLabels(props: Omit<ConfirmDeleteActionsProps, "cancelRef">) {
  const t = useTranslations("common");
  const confirm = useConfirmLabel({
    confirmLabel: props.confirmLabel ?? t("actions.delete"),
    isPending: props.isPending,
    pendingLabel: props.pendingLabel,
    failure: props.failure,
  });
  return { cancel: t("actions.cancel"), confirm };
}

function ConfirmDeleteActions({ cancelRef, ...props }: ConfirmDeleteActionsProps) {
  const { tone, isPending } = props;
  const labels = useDeleteActionLabels(props);
  return (
    <DialogFooter>
      <Button
        ref={cancelRef}
        type="button"
        variant="outline"
        onClick={props.onCancel}
        disabled={isPending}
      >
        {labels.cancel}
      </Button>
      <Button
        type="button"
        variant={tone === "primary" ? "default" : "destructive"}
        onClick={props.onConfirm}
        disabled={isPending}
        busy={isPending}
        pendingLabel={labels.confirm.pending}
        reserveLabels={labels.confirm.widths}
      >
        {labels.confirm.label}
      </Button>
    </DialogFooter>
  );
}
