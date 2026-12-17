"use client";

import type { RecordCommentView } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ReviewCommentList } from "../../../../shared/ui/feedback/review-comment-list";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";

/**
 * Reviewer comments on one tracked-work record inside the Overview details.
 * The lead surface is read-only by design: reviewers compose, the lead reads,
 * so this mounts the shared comment stack without a composer and self-suppresses
 * when the record carries no comments.
 */
export function TrackedWorkComments({
  item,
}: {
  readonly item: StatusOverviewItem;
}): JSX.Element | null {
  const t = useTranslations("leadOverview");
  const comments: readonly RecordCommentView[] = item.comments;
  if (comments.length === 0) return null;
  return (
    <div data-testid={`tracked-work-comments-${item.key}`} className="flex flex-col gap-1.5">
      <span className="text-xs font-bold uppercase tracking-[0.09em] text-[var(--color-muted-foreground)]">
        {t("cm.rv")}
      </span>
      <ReviewCommentList comments={comments} />
    </div>
  );
}
