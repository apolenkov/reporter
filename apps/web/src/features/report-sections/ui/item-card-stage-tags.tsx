import type { JSX } from "react";

import type { ItemCardStageTags } from "../model/stage-ownership/stage-tags";

export function ItemCardStageTagsRow(props: ItemCardStageTags): JSX.Element | null {
  if (props.isActivityItem) return null;
  const { stageTags, stageTagsLabel, visibleStageTags, hiddenStageCount } = props;
  // Product items always carry at least one stage. An empty value is not a
  // supported product state, so do not expose a synthetic warning in the UI.
  if (stageTags.length === 0) return null;
  return (
    <span
      role="img"
      className="inline-flex min-w-0 flex-wrap items-center justify-end gap-1"
      aria-label={`Item stages: ${stageTagsLabel}`}
      title={stageTagsLabel}
    >
      {visibleStageTags.map((stage) => (
        <span
          key={stage}
          className="inline-flex max-w-[92px] items-center truncate rounded-[var(--radius-pill)] border border-[var(--color-primary)]/40 px-2 py-0.5 text-xs font-semibold text-[var(--color-primary)]"
          title={stage}
        >
          {stage}
        </span>
      ))}
      {hiddenStageCount > 0 && (
        <span
          className="inline-flex w-fit items-center rounded-[var(--radius-pill)] bg-[var(--color-muted)] px-2 py-0.5 text-xs font-semibold text-[var(--color-muted-foreground)]"
          title={stageTagsLabel}
        >
          +{hiddenStageCount}
        </span>
      )}
    </span>
  );
}
