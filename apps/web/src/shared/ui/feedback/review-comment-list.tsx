"use client";

import { formatOrganizationMomentWithYear, type RecordCommentView } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { useOrganizationTimeZone } from "../../lib/auth/session-provider";

interface ReviewCommentItemProps {
  readonly comment: RecordCommentView;
  readonly timeZone: string;
  readonly renderAction: ((comment: RecordCommentView) => ReactNode) | undefined;
}

function ReviewCommentItem({ comment, timeZone, renderAction }: ReviewCommentItemProps) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  return (
    <li className="rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-muted)] px-2.5 py-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="min-w-0 break-words text-xs font-semibold text-[var(--color-foreground)] [overflow-wrap:anywhere]">
          {comment.reviewerName ?? t("shared.feedback.reviewer")}
        </span>
        <span className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2">
          <span className="min-w-0 text-xs text-[var(--color-muted-foreground)] [overflow-wrap:anywhere]">
            {formatOrganizationMomentWithYear(comment.createdAt, timeZone, { locale })}
          </span>
          {renderAction?.(comment)}
        </span>
      </div>
      <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-snug text-[var(--color-foreground)] [overflow-wrap:anywhere]">
        {comment.text}
      </p>
    </li>
  );
}

// Shared read-only comment stack. `renderAction` injects a per-comment control
// (e.g. Delete) without this component owning mutations — lead surface passes nothing.
export function ReviewCommentList({
  comments,
  className,
  renderAction,
}: {
  readonly comments: readonly RecordCommentView[];
  readonly className?: string;
  readonly renderAction?: (comment: RecordCommentView) => ReactNode;
}): JSX.Element | null {
  const t = useTranslations("leadRecords");
  const timeZone = useOrganizationTimeZone();
  if (comments.length === 0) return null;
  return (
    <ul
      className={`flex flex-col gap-4 ${className ?? ""}`}
      aria-label={t("shared.feedback.commentsAria")}
    >
      {comments.map((comment) => (
        <ReviewCommentItem
          key={comment.id}
          comment={comment}
          timeZone={timeZone}
          renderAction={renderAction}
        />
      ))}
    </ul>
  );
}
