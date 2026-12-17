import type { AppLocale } from "../../../../i18n/config";
import { createTranslatorFor } from "../../../../i18n/translate";
import type { DraftRecordSaveState } from "../../model/status-overview-next-step/types";

const LABELS: Record<DraftRecordSaveState, "uf.l" | "uf.p" | "uf.e" | "uf.u" | "uf.s"> = {
  local: "uf.l",
  pending: "uf.p",
  error: "uf.e",
  uncertain: "uf.u",
  saved: "uf.s",
};

export function unfinishedRecordLabel(
  state: DraftRecordSaveState | undefined,
  locale: AppLocale = "en",
): string {
  const t = createTranslatorFor(locale, "leadOverview");
  return state === undefined ? t("uf.n") : t(LABELS[state]);
}
