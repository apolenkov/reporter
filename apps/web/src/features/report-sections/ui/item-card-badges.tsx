import { Badge } from "@weeklyreport/ui/components/ui/badge";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import { StatusGlyph } from "../../../shared/ui/feedback/slide-status-badge";
import { HintTooltip } from "../../../shared/ui/report-shell/reason-tooltip";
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
  const lockTitle = statusLockTitle(alarmLocked, lockAuthorName, t);
  const statusPill = (
    <Badge
      tone="plain"
      className="w-fit shrink-0 gap-1"
      style={{ background: badge.bg, color: badge.text }}
    >
      {displayStatus === "blocked" || displayStatus === "at-risk" ? (
        <StatusGlyph status={displayStatus} className="size-3" />
      ) : null}
      {t(BADGE_LABEL_KEYS[displayStatus])}
    </Badge>
  );
  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
      {lockTitle ? (
        <HintTooltip content={lockTitle} describedBy>
          {statusPill}
        </HintTooltip>
      ) : (
        statusPill
      )}
      {priorityRank != null && (
        <HintTooltip content={t("card.priority", { rank: priorityRank })}>
          <Badge
            tone="plain"
            role="img"
            className="w-fit shrink-0 px-2 py-0.5 font-bold"
            style={{
              background: "var(--color-brand-gold)",
              color: "var(--color-foreground)",
            }}
            aria-label={t("card.priority", { rank: priorityRank })}
          >
            {t("card.priorityShort", { rank: priorityRank })}
          </Badge>
        </HintTooltip>
      )}
      {publishedLocked && <PublishedRecordMarker />}
    </div>
  );
}
