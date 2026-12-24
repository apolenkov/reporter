"use client";

import { MAX_REOPEN_NOTE_LENGTH } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import type { Ref } from "react";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { useIsOnline } from "../../lib/query/use-is-online";
import { OfflineActionStatus } from "./offline-action-status";

export type ReopenDecision = "approved" | "rejected";

export interface ReopenRespondFormProps {
  readonly requestId: string;
  readonly note: string;
  readonly onNoteChange: (note: string) => void;
  readonly onCancel: () => void;
  readonly onReject: () => void;
  readonly onApprove: () => void;
  readonly isPending: boolean;
  readonly pendingDecision: ReopenDecision | undefined;
  readonly textareaRef?: Ref<HTMLTextAreaElement> | undefined;
}

interface DecisionButtonProps {
  readonly decision: ReopenDecision;
  readonly onClick: () => void;
  readonly isPending: boolean;
  readonly pendingDecision: ReopenDecision | undefined;
}

const DECISION_LOOK = {
  rejected: { variant: "destructive", labelKey: "shared.forms.reject" },
  approved: { variant: "default", labelKey: "shared.forms.approve" },
} as const;

function DecisionButton({ decision, onClick, isPending, pendingDecision }: DecisionButtonProps) {
  const t = useTranslations("leadRecords");
  const common = useTranslations("common");
  const isOnline = useIsOnline();
  const pendingLabel = isOnline ? t("shared.forms.saving") : common("confirmation.offlinePending");
  const { variant, labelKey } = DECISION_LOOK[decision];
  return (
    <Button
      type="button"
      variant={variant}
      size="sm"
      data-interaction-effect="mutation-required"
      onClick={onClick}
      disabled={isPending && pendingDecision !== decision}
      busy={isPending && pendingDecision === decision}
    >
      {isPending && pendingDecision === decision ? pendingLabel : t(labelKey)}
    </Button>
  );
}

function ReopenRespondActions({
  onCancel,
  onReject,
  onApprove,
  isPending,
  pendingDecision,
}: Pick<
  ReopenRespondFormProps,
  "onCancel" | "onReject" | "onApprove" | "isPending" | "pendingDecision"
>) {
  const common = useTranslations("common");
  const pending = { isPending, pendingDecision };
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={isPending}>
        {common("actions.cancel")}
      </Button>
      <DecisionButton decision="rejected" onClick={onReject} {...pending} />
      <DecisionButton decision="approved" onClick={onApprove} {...pending} />
    </div>
  );
}

type ReopenNoteProps = Pick<
  ReopenRespondFormProps,
  "requestId" | "note" | "onNoteChange" | "isPending" | "textareaRef"
>;

function ReopenNoteLabel({ requestId }: { readonly requestId: string }) {
  const t = useTranslations("leadRecords");
  return (
    <label
      htmlFor={`reopen-note-${requestId}`}
      className="block text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]"
    >
      {t("shared.forms.reopenNoteLabel", { max: MAX_REOPEN_NOTE_LENGTH })}
    </label>
  );
}

function ReopenNoteField({
  requestId,
  note,
  onNoteChange,
  isPending,
  textareaRef,
}: ReopenNoteProps) {
  const t = useTranslations("leadRecords");
  return (
    <>
      <ReopenNoteLabel requestId={requestId} />
      <Textarea
        ref={textareaRef}
        id={`reopen-note-${requestId}`}
        name="reopen-note"
        autoComplete="off"
        value={note}
        disabled={isPending}
        onChange={(event) => {
          onNoteChange(event.target.value);
        }}
        maxLength={MAX_REOPEN_NOTE_LENGTH}
        placeholder={t("shared.forms.reopenNotePlaceholder")}
        style={{ minHeight: "3.75rem" }}
      />
    </>
  );
}

export function ReopenRespondForm({ textareaRef, ...form }: ReopenRespondFormProps): JSX.Element {
  return (
    <div className="mt-3 space-y-2 rounded-[var(--radius)] border border-[var(--color-brand-accent)] bg-[var(--color-approval-surface)] p-3">
      <ReopenNoteField {...form} textareaRef={textareaRef} />
      <ReopenRespondActions
        onCancel={form.onCancel}
        onReject={form.onReject}
        onApprove={form.onApprove}
        isPending={form.isPending}
        pendingDecision={form.pendingDecision}
      />
      <OfflineActionStatus pending={form.isPending} />
    </div>
  );
}
