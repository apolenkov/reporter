"use client";

import { useTranslations } from "../../../../i18n/provider";
import type { MeetingRecord } from "../../model/product-scope/meeting-slide-products";

/** The state of a record in words, for readers who do not see its mark. */
export function useStateWord(tone: MeetingRecord["tone"]): string {
  const t = useTranslations("common");
  const tSlides = useTranslations("siteSlides");
  const words: Readonly<Record<MeetingRecord["tone"], string>> = {
    neutral: t("progress.inProgress"),
    planned: t("progress.planned"),
    note: tSlides("rows.toneDecision"),
    completed: t("progress.done"),
    "at-risk": t("statuses.atRisk"),
    blocked: t("statuses.blocked"),
    paused: t("progress.paused"),
    postponed: t("progress.postponed"),
  };
  return words[tone];
}
