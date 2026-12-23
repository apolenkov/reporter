"use client";

import {
  MAX_FEEDBACK_DISMISS_REASON_LENGTH,
  MAX_FEEDBACK_MESSAGE_LENGTH,
} from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { cn } from "@weeklyreport/ui/lib/utils";
import { type JSX, useEffect, useRef, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ConfirmationDialog } from "../../../shared/ui/dialogs/confirmation-dialog";
import { Form } from "../../../shared/ui/forms/form/form";
import type { FeedbackCardItem } from "./feedback-record-card";

const CANCEL_ACTION_KEY = "actions.cancel" as const;

function FormError({ message, className }: { readonly message: string; className?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className={cn("text-sm text-[var(--color-destructive)]", className)}>
      {message}
    </p>
  );
}

function FormActions({
  pending,
  submitVariant,
  submitLabel,
  pendingLabel,
  onCancel,
}: {
  readonly pending: boolean;
  readonly submitVariant?: "destructive";
  readonly submitLabel: string;
  readonly pendingLabel: string;
  readonly onCancel: () => void;
}) {
  const tc = useTranslations("common");
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" size="touch" onClick={onCancel}>
        {tc(CANCEL_ACTION_KEY)}
      </Button>
      <Button type="submit" variant={submitVariant} size="touch" busy={pending}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </div>
  );
}

/** Submit state of the text forms: an empty text is named at its field, a filled one is sent once. */
function useTextSubmit(text: string, failureMessage: string) {
  const tAdmin = useTranslations("adminCore");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [tried, setTried] = useState(false);
  // Ref guard: two submits in the same tick share one render closure, so a
  // state flag alone cannot stop the second call. Reset only on failure;
  // success unmounts the form.
  const busyRef = useRef(false);
  const submit = (send: (value: string) => Promise<void>) => {
    setTried(true);
    const value = text.trim();
    if (busyRef.current || !value) return;
    busyRef.current = true;
    setPending(true);
    setError("");
    void send(value).catch(() => {
      setError(failureMessage);
      busyRef.current = false;
      setPending(false);
    });
  };
  const fieldError = tried && !text.trim() ? tAdmin("shell.requiredField") : undefined;
  return { pending, error, fieldError, submit };
}

export function FeedbackEditForm({
  item,
  onEdit,
  onCancel,
}: {
  readonly item: FeedbackCardItem;
  readonly onEdit: (id: string, value: string) => Promise<void>;
  readonly onCancel: () => void;
}): JSX.Element {
  const t = useTranslations("headFeedback");
  const [value, setValue] = useState(item.message);
  const { pending, error, fieldError, submit } = useTextSubmit(value, t("workflows.editError"));
  return (
    <Form
      id={`feedback-edit-${item.id}`}
      className="mt-4 grid w-full gap-2"
      onSubmit={() => {
        submit(async (text) => {
          await onEdit(item.id, text);
          onCancel();
        });
      }}
    >
      <Field label={t("workflows.originalFeedback")} required error={fieldError}>
        <Textarea
          maxLength={MAX_FEEDBACK_MESSAGE_LENGTH}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
          }}
        />
      </Field>
      <FormActions
        pending={pending}
        submitLabel={t("workflows.saveChanges")}
        pendingLabel={t("workflows.saving")}
        onCancel={onCancel}
      />
      <FormError message={error} />
    </Form>
  );
}

export function FeedbackReplyForm({
  item,
  onReply,
  onCancel,
}: {
  readonly item: FeedbackCardItem;
  readonly onReply: (id: string, value: string) => Promise<void>;
  readonly onCancel: () => void;
}): JSX.Element {
  const t = useTranslations("headFeedback");
  const [value, setValue] = useState("");
  const { pending, error, fieldError, submit } = useTextSubmit(value, t("workflows.replyError"));
  return (
    <Form
      id={`feedback-reply-${item.id}`}
      className="mt-4 grid w-full gap-2"
      onSubmit={() => {
        submit(async (text) => {
          await onReply(item.id, text);
          onCancel();
        });
      }}
    >
      <Field label={t("workflows.reply")} required error={fieldError}>
        <Textarea
          maxLength={MAX_FEEDBACK_MESSAGE_LENGTH}
          placeholder={t("workflows.replyPlaceholder")}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
          }}
        />
      </Field>
      <FormActions
        pending={pending}
        submitLabel={t("workflows.sendReply")}
        pendingLabel={t("workflows.sending")}
        onCancel={onCancel}
      />
      <FormError message={error} />
    </Form>
  );
}

export function FeedbackDismissForm({
  item,
  onDismiss,
  onCancel,
}: {
  readonly item: FeedbackCardItem;
  readonly onDismiss: (id: string, reason: string) => Promise<void>;
  readonly onCancel: () => void;
}): JSX.Element {
  const t = useTranslations("headFeedback");
  const [reason, setReason] = useState("");
  const { pending, error, fieldError, submit } = useTextSubmit(reason, t("workflows.dismissError"));
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    reasonRef.current?.focus();
  }, []);
  return (
    <section
      id={`feedback-dismiss-${item.id}`}
      aria-label={t("workflows.confirmDismissAria")}
      className="mt-4 w-full rounded-lg border border-[var(--color-status-blocked-bg)] bg-[var(--color-destructive-surface-subtle)] p-4"
    >
      <p className="text-sm font-medium text-[var(--color-destructive-emphasis)]">
        {t("workflows.dismissQuestion")}
      </p>
      <Form
        className="mt-2 grid w-full gap-3"
        onSubmit={() => {
          submit(async (text) => {
            await onDismiss(item.id, text);
            onCancel();
          });
        }}
      >
        <Field label={t("workflows.dismissReason")} required error={fieldError}>
          <Textarea
            ref={reasonRef}
            maxLength={MAX_FEEDBACK_DISMISS_REASON_LENGTH}
            value={reason}
            onChange={(event) => {
              setReason(event.target.value);
            }}
          />
        </Field>
        <FormActions
          pending={pending}
          submitVariant="destructive"
          submitLabel={t("workflows.confirmDismiss")}
          pendingLabel={t("workflows.dismissing")}
          onCancel={onCancel}
        />
      </Form>
      <FormError message={error} className="mt-2" />
    </section>
  );
}

export function FeedbackDeleteForm({
  item,
  onDelete,
  onCancel,
}: {
  readonly item: FeedbackCardItem;
  readonly onDelete: (id: string) => Promise<void>;
  readonly onCancel: () => void;
}): JSX.Element {
  const t = useTranslations("headFeedback");
  const tc = useTranslations("common");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  // Same-tick double-submit guard; see FeedbackEditForm.
  const busyRef = useRef(false);
  return (
    <ConfirmationDialog
      open={true}
      onClose={onCancel}
      onConfirm={() => {
        void (async () => {
          if (busyRef.current) return;
          busyRef.current = true;
          setPending(true);
          setError("");
          try {
            await onDelete(item.id);
            onCancel();
          } catch {
            setError(t("workflows.deleteError"));
            busyRef.current = false;
            setPending(false);
          }
        })();
      }}
      title={t("workflows.deleteTitle")}
      description={t("workflows.deleteDescription")}
      confirmLabel={pending ? t("workflows.deleting") : t("workflows.deletePermanently")}
      cancelLabel={tc(CANCEL_ACTION_KEY)}
      variant="destructive"
      isPending={pending}
    >
      <FormError message={error} />
    </ConfirmationDialog>
  );
}
