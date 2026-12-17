import { toast } from "sonner";

import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import {
  type ActionProps,
  weekMoveFocusKey,
} from "../status-overview-inline-item-editor/status-overview-item-actions";
function isWeekShortcut(event: React.KeyboardEvent) {
  return (
    event.altKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.metaKey &&
    ["ArrowRight", "ArrowLeft"].includes(event.key) &&
    !(event.target instanceof Element && event.target.closest("input,textarea,[role=dialog]"))
  );
}

export function moveShortcut(
  props: ActionProps & { line: { moveReason: string | undefined } },
  event: React.KeyboardEvent,
  locale: AppLocale = "en",
): void {
  const { item, line, onMoveItem } = props;
  if (!isWeekShortcut(event) || item.source === "previous" || !onMoveItem) return;
  const current = item.source === "current";
  event.preventDefault();
  if (event.key !== (current ? "ArrowRight" : "ArrowLeft")) {
    const t = createTranslatorFor(locale, "leadOverview");
    toast.info(current ? t("rec.sT") : t("rec.sN"));
    return;
  }
  if (line.moveReason) toast.info(line.moveReason);
  else onMoveItem(item, current ? "next" : "current", weekMoveFocusKey(item));
}
