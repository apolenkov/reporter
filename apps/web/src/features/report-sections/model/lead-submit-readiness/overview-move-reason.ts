import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { StatusOverviewItem } from "../status-overview-next-step/status-overview";

export function overviewMoveReason(
  item: StatusOverviewItem,
  occupied: boolean,
  locale: AppLocale = "en",
): string | undefined {
  const t = createTranslatorFor(locale, "leadBoard");
  if (item.editTarget?.focusNextStep) return t("move.nextStepStays");
  if (item.nextStepText?.trim()) return t("move.nextStepPlanned");
  if (occupied)
    return item.source === "next" ? t("move.thisWeekHasItem") : t("move.nextWeekHasItem");
  if (!item.stableId) return t("move.notSaved");
  if (item.resolution) return t("move.wontDo");
  if (!item.editTarget) return t("move.readOnly");
  if (item.workflowStatus === "done") return t("move.doneStays");
  return undefined;
}
