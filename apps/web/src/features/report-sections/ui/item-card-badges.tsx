import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import type { StatusBadge } from "../model/item-card-style";
import type { ItemStatus } from "../model/status-overview-next-step/types";
import { PublishedRecordMarker } from "./item-card-actions";

interface ItemCardBadgesProps {
  readonly badge: StatusBadge;
  readonly displayStatus: ItemStatus;
  readonly alarmLocked: boolean;
  readonly lockAuthorName: string | undefined;
  readonly priorityRank: number | null | undefined;
  readonly publishedLocked: boolean;
}

type CardTranslator = AppTranslator<"leadBoard">;

const BADGE_LABEL_KEYS = {
  "in-progress": "card.inProgress",
  completed: "card.done",
  blocked: "card.blocked",
  "at-risk": "card.atRisk",
  planned: "card.planned",
  paused: "card.paused",
  postponed: "card.postponed",
} as const satisfies Record<ItemStatus, string>;

function statusLockTitle(
  alarmLocked: boolean,
  lockAuthorName: string | undefined,
  t: CardTranslator,
): string | undefined {
  if (!alarmLocked) return undefined;
  if (lockAuthorName) return t("card.lockedBy", { author: lockAuthorName });
  return t("card.locked");
}

export function ItemCardBadges({
  badge,
  displayStatus,
  alarmLocked,
  lockAuthorName,
  priorityRank,
  publishedLocked,
}: ItemCardBadgesProps): JSX.Element {
  const t = useTranslations("leadBoard");
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
      <span
        className="inline-flex w-fit shrink-0 items-center gap-1 rounded-[var(--radius-pill)] px-2.5 py-0.5 text-xs font-semibold"
        style={{ background: badge.bg, color: badge.text }}
        title={statusLockTitle(alarmLocked, lockAuthorName, t)}
      >
        {t(BADGE_LABEL_KEYS[displayStatus])}
      </span>
      {priorityRank != null && (
        <span
          role="img"
          className="inline-flex w-fit shrink-0 items-center rounded-[var(--radius-pill)] px-2 py-0.5 text-xs font-bold tabular-nums"
          style={{
            background: "var(--color-brand-gold)",
            color: "var(--color-foreground)",
          }}
          aria-label={t("card.priority", { rank: priorityRank })}
          title={t("card.priorityRank", { rank: priorityRank })}
        >
          {t("card.priorityShort", { rank: priorityRank })}
        </span>
      )}
      {publishedLocked && <PublishedRecordMarker />}
    </div>
  );
}
