import { toast } from "sonner";

import type { AppTranslator } from "../../../../i18n/provider";
import {
  type DelegatedKeyEvent,
  matchesShortcut,
} from "../../../../shared/lib/keyboard/shortcut-registry";
import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import {
  type ActionProps,
  weekMoveFocusKey,
} from "../status-overview-inline-item-editor/status-overview-item-actions";

function isWithin(event: DelegatedKeyEvent, selector: string): boolean {
  return event.target instanceof Element && event.target.closest(selector) !== null;
}

interface MovableRecord {
  readonly source: StatusOverviewItem["source"];
  readonly reason: string | undefined;
  readonly move: () => void;
}

function moveOrExplain(
  record: MovableRecord,
  next: boolean,
  t: AppTranslator<"leadOverview">,
): void {
  const current = record.source === "current";
  if (next !== current) toast.info(current ? t("rec.sT") : t("rec.sN"));
  else if (record.reason) toast.info(record.reason);
  else record.move();
}

/** Alt+arrow on a record: moves it to the other week or says why it cannot move. */
export function moveOnWeekShortcut(
  event: DelegatedKeyEvent,
  record: MovableRecord,
  t: AppTranslator<"leadOverview">,
): void {
  const next = matchesShortcut(event, "moveNext");
  if (!next && !matchesShortcut(event, "movePrev")) return;
  // In a text field Alt+arrow moves the caret by a word.
  if (record.source === "previous" || isWithin(event, "input,textarea")) return;
  event.preventDefault();
  moveOrExplain(record, next, t);
}

export function moveShortcut(
  { item, line, onMoveItem }: ActionProps & { line: { moveReason: string | undefined } },
  event: DelegatedKeyEvent,
  t: AppTranslator<"leadOverview">,
): void {
  // React events bubble out of a panel opened from this line; the panel answers itself.
  if (!onMoveItem || isWithin(event, "[role=dialog]")) return;
  const target = item.source === "current" ? "next" : "current";
  moveOnWeekShortcut(
    event,
    {
      source: item.source,
      reason: line.moveReason,
      move: () => {
        onMoveItem(item, target, weekMoveFocusKey(item));
      },
    },
    t,
  );
}
