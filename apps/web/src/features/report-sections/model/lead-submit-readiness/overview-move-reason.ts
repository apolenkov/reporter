import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { StatusOverviewItem } from "../status-overview-next-step/status-overview";

type LeadBoardTranslator = ReturnType<typeof createTranslatorFor<"leadBoard">>;
type LeadBoardKey = Parameters<LeadBoardTranslator>[0];

/** First matching rule names the reason the row cannot move; the order is the answer. */
const MOVE_REASON_RULES: readonly {
  key: LeadBoardKey;
  when: (item: StatusOverviewItem, occupied: boolean) => boolean;
}[] = [
  { when: (item) => Boolean(item.editTarget?.focusNextStep), key: "move.nextStepStays" },
  { when: (item, occupied) => occupied && item.source === "next", key: "move.thisWeekHasItem" },
  // Rule contract: when() receives the item first; this rule reads only the occupancy flag.
  { when: (_item, occupied) => occupied, key: "move.nextWeekHasItem" },
  { when: (item) => !item.stableId, key: "move.notSaved" },
  { when: (item) => Boolean(item.resolution), key: "move.wontDo" },
  { when: (item) => !item.editTarget, key: "move.readOnly" },
  { when: (item) => item.workflowStatus === "done", key: "move.doneStays" },
];

export function overviewMoveReason(
  item: StatusOverviewItem,
  occupied: boolean,
  locale: AppLocale = "en",
): string | undefined {
  const rule = MOVE_REASON_RULES.find((candidate) => candidate.when(item, occupied));
  return rule === undefined ? undefined : createTranslatorFor(locale, "leadBoard")(rule.key);
}
