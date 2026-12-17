"use client";

import type { RecordOmissionSummary } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../i18n/provider";
import { recordOmissionNoticeText } from "../../lib/format/record-omission-text";

/** The notice sits apart from the pending-section count and the status alarms. */
export function RecordOmissionNotice({
  summary,
}: {
  readonly summary: RecordOmissionSummary;
}): JSX.Element | null {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  const text = recordOmissionNoticeText(summary, locale);
  if (text === null) return null;
  return (
    <p
      role="note"
      aria-label={t("shared.feedback.recordsNotShown")}
      className="rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-muted)] px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      {text}
    </p>
  );
}
