"use client";

import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import type { HistoryEntry } from "../../../report-sections";
import { deriveHistoryStats } from "../history/lead-history-stats";

interface LeadHistoryRegularityProps {
  readonly entries: readonly HistoryEntry[];
  readonly streak: number;
}

function streakCopy(streak: number, total: number, t: AppTranslator<"leadPeriod">): string {
  const recentKey =
    streak === 1 ? "historySidebar.recentSubmitted" : "historySidebar.recentNotCompletedLead";
  const text = streak > 1 ? t("historySidebar.streakSubmitted", { count: streak }) : t(recentKey);
  return streak > total ? `${text} ${t("historySidebar.streakWithArchive")}` : text;
}

export function LeadHistoryRegularity({
  entries,
  streak,
}: LeadHistoryRegularityProps): JSX.Element | null {
  const t = useTranslations("leadPeriod");
  const { total, submitted } = deriveHistoryStats(entries);
  if (total === 0 && streak === 0) return null;
  return (
    <p className="min-w-0 break-words text-sm text-[var(--color-muted-foreground)]">
      {t("historySidebar.submissionStatus")}:{" "}
      {total > 0 ? `${t("historySidebar.submittedOfTotal", { submitted, total })} · ` : null}
      {streakCopy(streak, total, t)}
    </p>
  );
}
