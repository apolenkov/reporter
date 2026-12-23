"use client";

import {
  MAX_FEEDBACK_DISMISS_REASON_LENGTH,
  MAX_FEEDBACK_MESSAGE_LENGTH,
} from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { Field } from "@weeklyreport/ui/components/ui/forms/field";
import { type JSX, useEffect, useRef, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ConfirmationDialog } from "../../../shared/ui/dialogs/confirmation-dialog";
import type { FeedbackCardItem } from "./feedback-record-card";

const CANCEL_ACTION_KEY = "actions.cancel" as const;

function FormActions({
  pending,
  disabled,
  submitLabel,
  pendingLabel,
  onCancel,
}: {
  readonly pending: boolean;
  readonly disabled: boolean;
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
      <Button type="submit" size="touch" disabled={disabled} busy={pending}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </div>
  );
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
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  // Ref guard: two submits in the same tick share one render closure, so a
  // state flag alone cannot stop the second call. Reset only on failure;
  // success unmounts via onCancel.
  const busyRef = useRef(false);
  return (
    <form
      id={`feedback-edit-${item.id}`}
      className="mt-4 grid w-full gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void (async () => {
          if (busyRef.current || !value.trim()) return;
          busyRef.current = true;
          setPending(true);
          setError("");
          try {
            await onEdit(item.id, value.trim());
            onCancel();
          } catch {
            setError(t("workflows.editError"));
            busyRef.current = false;
            setPending(false);
          }
        })();
      }}
    >
      <Field label={t("workflows.originalFeedback")}>
        <Textarea
          maxLength={MAX_FEEDBACK_MESSAGE_LENGTH}
          required
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </Field>
      <FormActions
        pending={pending}
        disabled={!value.trim()}
        submitLabel={t("workflows.saveChanges")}
        pendingLabel={t("workflows.saving")}
        onCancel={onCancel}
      />
      {error ? (
        <p role="alert" className="text-sm text-[var(--color-destructive)]">
          {error}
        </p>
      ) : null}
    </form>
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
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  // Same-tick double-submit guard; see FeedbackEditForm.
  const busyRef = useRef(false);
  return (
    <form
      id={`feedback-reply-${item.id}`}
      className="mt-4 grid w-full gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        void (async () => {
          if (busyRef.current || !value.trim()) return;
          busyRef.current = true;
          setPending(true);
          setError("");
          try {
            await onReply(item.id, value.trim());
            onCancel();
          } catch {
            setError(t("workflows.replyError"));
            busyRef.current = false;
            setPending(false);
          }
        })();
      }}
    >
      <Field label={t("workflows.reply")}>
        <Textarea
          maxLength={MAX_FEEDBACK_MESSAGE_LENGTH}
          placeholder={t("workflows.replyPlaceholder")}
          required
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </Field>
      <FormActions
        pending={pending}
        disabled={!value.trim()}
        submitLabel={t("workflows.sendReply")}
        pendingLabel={t("workflows.sending")}
        onCancel={onCancel}
      />
      {error ? (
        <p role="alert" className="text-sm text-[var(--color-destructive)]">
          {error}
        </p>
      ) : null}
    </form>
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
  const tc = useTranslations("common");
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  // Same-tick double-submit guard; see FeedbackEditForm.
  const busyRef = useRef(false);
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
      <label className="mt-2 grid gap-1 text-sm text-[var(--color-destructive-emphasis)]">
        {t("workflows.reasonRequired")}
        <Textarea
          ref={reasonRef}
          maxLength={MAX_FEEDBACK_DISMISS_REASON_LENGTH}
          required
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="touch" onClick={onCancel}>
          {tc(CANCEL_ACTION_KEY)}
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="touch"
          disabled={!reason.trim()}
          busy={pending}
          onClick={() => {
            void (async () => {
              if (busyRef.current || !reason.trim()) return;
              busyRef.current = true;
              setPending(true);
              setError("");
              try {
                await onDismiss(item.id, reason.trim());
                onCancel();
              } catch {
                setError(t("workflows.dismissError"));
                busyRef.current = false;
                setPending(false);
              }
            })();
          }}
        >
          {pending ? t("workflows.dismissing") : t("workflows.confirmDismiss")}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-sm text-[var(--color-destructive)]">
          {error}
        </p>
      ) : null}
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
      {error ? (
        <p role="alert" className="text-sm text-[var(--color-destructive)]">
          {error}
        </p>
      ) : null}
    </ConfirmationDialog>
  );
}
