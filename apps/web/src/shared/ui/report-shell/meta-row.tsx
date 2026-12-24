"use client";
import { Badge } from "@weeklyreport/ui/components/ui/badge";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { stageDisplayName } from "../../lib/format/stage/stage-label";
import { HintTooltip } from "./reason-tooltip";

function StageChips({ stageTags }: { readonly stageTags: readonly string[] }) {
  const locale = useAppLocale();
  if (stageTags.length === 0) return null;
  const occurrences = new Map<string, number>();
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {stageTags.map((stage) => {
        const occurrence = occurrences.get(stage) ?? 0;
        occurrences.set(stage, occurrence + 1);
        return (
          <Badge key={`${stage}:${occurrence}`} tone="primary">
            {stageDisplayName(stage, locale)}
          </Badge>
        );
      })}
    </span>
  );
}

interface MetaRowProps {
  readonly authorName: string | null | undefined;
  readonly stageTags: readonly string[];
  readonly ariaLabel?: string;
  readonly className?: string;
  // Mark foreign rows read-only after the author name.
  readonly foreign?: boolean;
}

function AuthorMeta({
  authorName,
  foreign,
}: {
  readonly authorName: string | null | undefined;
  readonly foreign: boolean;
}) {
  const t = useTranslations("leadRecords");
  const showReadOnly = foreign && Boolean(authorName);
  return (
    <span className="truncate text-xs font-medium text-[var(--color-muted-foreground)]">
      {authorName ?? ""}
      {showReadOnly && (
        <HintTooltip content={t("shared.feedback.metaReadOnly")}>
          <span role="img" aria-label={t("shared.feedback.metaReadOnly")}>
            {" 🔒"}
          </span>
        </HintTooltip>
      )}
    </span>
  );
}

export function MetaRow({
  authorName,
  stageTags,
  ariaLabel,
  className = "mt-3",
  foreign = false,
}: MetaRowProps): JSX.Element {
  return (
    <div
      className={`${className} flex items-center justify-between gap-2`}
      role="group"
      aria-label={ariaLabel}
    >
      <AuthorMeta authorName={authorName} foreign={foreign} />
      <StageChips stageTags={stageTags} />
    </div>
  );
}
