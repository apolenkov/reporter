import type { JSX } from "react";

import type { StatusBadge } from "../model/item-card-style";
import { PublishedRecordMarker } from "./item-card-actions";

interface ItemCardBadgesProps {
  readonly badge: StatusBadge;
  readonly alarmLocked: boolean;
  readonly lockAuthorName: string | undefined;
  readonly priorityRank: number | null | undefined;
  readonly publishedLocked: boolean;
}

function statusLockTitle(
  alarmLocked: boolean,
  lockAuthorName: string | undefined,
): string | undefined {
  if (!alarmLocked) return undefined;
  if (lockAuthorName)
    return `Status is set by ${lockAuthorName}'s covering risk/blocker — resolve it with them to change.`;
  return "Status is set by the covering risk/blocker — resolve it to change.";
}

export function ItemCardBadges({
  badge,
  alarmLocked,
  lockAuthorName,
  priorityRank,
  publishedLocked,
}: ItemCardBadgesProps): JSX.Element {
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
      <span
        className="inline-flex w-fit shrink-0 items-center gap-1 rounded-[var(--radius-pill)] px-2.5 py-0.5 text-xs font-semibold"
        style={{ background: badge.bg, color: badge.text }}
        title={statusLockTitle(alarmLocked, lockAuthorName)}
      >
        {badge.label}
      </span>
      {priorityRank != null && (
        <span
          role="img"
          className="inline-flex w-fit shrink-0 items-center rounded-[var(--radius-pill)] px-2 py-0.5 text-xs font-bold tabular-nums"
          style={{
            background: "var(--color-brand-gold)",
            color: "var(--color-foreground)",
          }}
          aria-label={`Priority ${priorityRank}`}
          title={`Priority rank ${priorityRank}`}
        >
          P{priorityRank}
        </span>
      )}
      {publishedLocked && <PublishedRecordMarker />}
    </div>
  );
}
