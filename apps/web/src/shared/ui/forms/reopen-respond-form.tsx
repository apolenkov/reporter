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
  const t = useTranslations("leadRecords");
  const common = useTranslations("common");
  const isOnline = useIsOnline();
  const pendingLabel = isOnline ? t("shared.forms.saving") : common("confirmation.offlinePending");
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button type="button" variant="outline" size="sm" onClick={onCancel} disabled={isPending}>
        {common("actions.cancel")}
      </Button>
      <Button
        type="button"
        variant="destructive"
        size="sm"
        data-interaction-effect="mutation-required"
        onClick={onReject}
        disabled={isPending && pendingDecision !== "rejected"}
        busy={isPending && pendingDecision === "rejected"}
      >
        {isPending && pendingDecision === "rejected" ? pendingLabel : t("shared.forms.reject")}
      </Button>
      <Button
        type="button"
        size="sm"
        data-interaction-effect="mutation-required"
        onClick={onApprove}
        disabled={isPending && pendingDecision !== "approved"}
        busy={isPending && pendingDecision === "approved"}
      >
        {isPending && pendingDecision === "approved" ? pendingLabel : t("shared.forms.approve")}
      </Button>
    </div>
  );
}

export function ReopenRespondForm({
  requestId,
  note,
  onNoteChange,
  onCancel,
  onReject,
  onApprove,
  isPending,
  pendingDecision,
  textareaRef,
}: ReopenRespondFormProps): JSX.Element {
  const t = useTranslations("leadRecords");
  return (
    <div className="mt-3 space-y-2 rounded-[var(--radius)] border border-[var(--color-brand-accent)] bg-[var(--color-approval-surface)] p-3">
      <label
        htmlFor={`reopen-note-${requestId}`}
        className="block text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]"
      >
        {t("shared.forms.reopenNoteLabel", { max: MAX_REOPEN_NOTE_LENGTH })}
      </label>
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
      <ReopenRespondActions
        onCancel={onCancel}
        onReject={onReject}
        onApprove={onApprove}
        isPending={isPending}
        pendingDecision={pendingDecision}
      />
      <OfflineActionStatus pending={isPending} />
    </div>
  );
}
