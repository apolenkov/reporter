"use client";

import { REVIEW_COMMENT_MAX_LENGTH } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Textarea } from "@weeklyreport/ui/components/ui/forms/controls";
import { type JSX, useId } from "react";

import { useTranslations } from "../../../../i18n/provider";

interface RecordCommentComposerProps {
  readonly draft: string;
  /** Submitted characters, excluding surrounding whitespace. */
  readonly characterCount: number;
  readonly onDraftChange: (value: string) => void;
  readonly onSubmit: () => void;
  readonly submitDisabled: boolean;
  readonly isPending: boolean;
  readonly feedbackId?: string;
  /** Accessible name; defaults to the generic label. */
  readonly label?: string | undefined;
  /** Accessible name of the submit button; its visible text stays first. */
  readonly submitLabel?: string | undefined;
  readonly validationError?: string | undefined;
}

export function RecordCommentComposer({
  draft,
  characterCount,
  onDraftChange,
  onSubmit,
  submitDisabled,
  isPending,
  feedbackId,
  label,
  submitLabel,
  validationError,
}: RecordCommentComposerProps): JSX.Element {
  const t = useTranslations("leadRecords");
  const accessibleLabel = label ?? t("review.comments.add");
  const id = useId();
  const limitId = `${id}-review-comment-limit`;
  const validationErrorId = `${id}-review-comment-validation-error`;
  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <Textarea
        placeholder={t("review.comments.placeholder")}
        name="review-comment"
        autoComplete="off"
        value={draft}
        disabled={isPending}
        onChange={(event) => onDraftChange(event.target.value)}
        aria-label={accessibleLabel}
        aria-invalid={validationError ? "true" : "false"}
        aria-describedby={[limitId, validationError ? validationErrorId : undefined, feedbackId]
          .filter(Boolean)
          .join(" ")}
      />
      <div className="flex items-start justify-between gap-2 text-compact">
        <div className="flex flex-col gap-0.5">
          <p className="text-[var(--color-muted-foreground)]">
            {t("review.comments.upTo", { max: REVIEW_COMMENT_MAX_LENGTH })}
          </p>
          {validationError ? (
            <p id={validationErrorId} role="alert" className="text-[var(--color-destructive)]">
              {validationError}
            </p>
          ) : null}
        </div>
        <p id={limitId} className="text-[var(--color-muted-foreground)]">
          {characterCount} / {REVIEW_COMMENT_MAX_LENGTH}
        </p>
      </div>
      <div className="flex justify-end">
        <Button
          type="submit"
          size="sm"
          busy={isPending}
          disabled={submitDisabled}
          aria-label={isPending ? undefined : submitLabel}
        >
          {isPending ? t("review.comments.adding") : t("review.comments.comment")}
        </Button>
      </div>
    </form>
  );
}
