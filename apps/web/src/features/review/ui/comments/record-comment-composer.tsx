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

function ComposerLimits({
  characterCount,
  validationError,
  limitId,
  validationErrorId,
}: {
  readonly characterCount: number;
  readonly validationError: string | undefined;
  readonly limitId: string;
  readonly validationErrorId: string;
}) {
  const t = useTranslations("leadRecords");
  return (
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
  );
}

function ComposerSubmit({
  isPending,
  disabled,
  label,
}: {
  readonly isPending: boolean;
  readonly disabled: boolean;
  readonly label: string | undefined;
}) {
  const t = useTranslations("leadRecords");
  return (
    <div className="flex justify-end">
      <Button
        type="submit"
        size="sm"
        busy={isPending}
        pendingLabel={t("review.comments.adding")}
        disabled={disabled}
        aria-label={isPending ? undefined : label}
      >
        {t("review.comments.comment")}
      </Button>
    </div>
  );
}

function ComposerField({
  props,
  describedBy,
}: {
  readonly props: RecordCommentComposerProps;
  readonly describedBy: string;
}) {
  const t = useTranslations("leadRecords");
  return (
    <Textarea
      placeholder={t("review.comments.placeholder")}
      name="review-comment"
      autoComplete="off"
      value={props.draft}
      disabled={props.isPending}
      onChange={(event) => {
        props.onDraftChange(event.target.value);
      }}
      aria-label={props.label ?? t("review.comments.add")}
      aria-invalid={props.validationError ? "true" : "false"}
      aria-describedby={describedBy}
    />
  );
}

function useComposerIds() {
  const id = useId();
  return {
    limitId: `${id}-review-comment-limit`,
    validationErrorId: `${id}-review-comment-validation-error`,
  };
}

export function RecordCommentComposer(props: RecordCommentComposerProps): JSX.Element {
  const { limitId, validationErrorId } = useComposerIds();
  const errorId = props.validationError ? validationErrorId : undefined;
  return (
    <form
      className="flex flex-col gap-1.5"
      onSubmit={(event) => {
        event.preventDefault();
        props.onSubmit();
      }}
    >
      <ComposerField
        props={props}
        describedBy={[limitId, errorId, props.feedbackId].filter(Boolean).join(" ")}
      />
      <ComposerLimits
        characterCount={props.characterCount}
        validationError={props.validationError}
        limitId={limitId}
        validationErrorId={validationErrorId}
      />
      <ComposerSubmit
        isPending={props.isPending}
        disabled={props.submitDisabled}
        label={props.submitLabel}
      />
    </form>
  );
}
