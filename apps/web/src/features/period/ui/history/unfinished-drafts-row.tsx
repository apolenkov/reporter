"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { joinPeriodLabel } from "../../../../shared/lib/format/format-date";
import type { HistoryEntry } from "../../../report-sections";
import { RetainedDraftsDialog, type RetainedDraftsSource } from "./retained-drafts-dialog";

interface KeptDraftsButtonProps {
  readonly entry: HistoryEntry;
  readonly retainedDrafts: NonNullable<HistoryEntry["retainedDrafts"]>;
  readonly onView: (source: RetainedDraftsSource) => void;
}

function KeptDraftsButton({ entry, retainedDrafts, onView }: KeptDraftsButtonProps) {
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  const periodLabel = joinPeriodLabel(entry.weekLabel, entry.dateRange, locale);
  const kept = retainedDrafts.risks + retainedDrafts.decisions;
  const keptLabel = t("retainedDrafts.kept", { count: kept });
  return (
    <Button
      type="button"
      data-testid="open-retained-drafts"
      variant="bare"
      className="mt-2 inline-flex min-h-[var(--touch-target-min)] items-center gap-1.5 self-start rounded-[var(--radius-pill)] px-2 text-compact font-semibold text-[var(--color-brand-accent)] underline-offset-2 hover:underline sm:min-h-8"
      aria-label={t("retainedDrafts.keptAria", { kept: keptLabel, period: periodLabel })}
      onClick={() => {
        onView({ reportId: entry.periodId, reportSectionId: entry.id, periodLabel });
      }}
    >
      {keptLabel}
    </Button>
  );
}

// Under the card, never inside its link: what the author's own section still
// keeps unfinished, or, once those drafts are gone, what the publication left
// out. The two are different facts and are never derived from each other.
export function UnfinishedDraftsRow({
  entry,
  onView,
}: {
  readonly entry: HistoryEntry;
  readonly onView: (source: RetainedDraftsSource) => void;
}): JSX.Element | null {
  const t = useTranslations("leadPeriod");
  if (entry.retainedDrafts) {
    return <KeptDraftsButton entry={entry} retainedDrafts={entry.retainedDrafts} onView={onView} />;
  }
  const omitted =
    (entry.publishedOmissions?.risks ?? 0) + (entry.publishedOmissions?.decisions ?? 0);
  if (omitted === 0) return null;
  return (
    <p className="mt-2 px-2 text-compact text-[var(--color-muted-foreground)]">
      {t("retainedDrafts.publishedWithout", { count: omitted })}
    </p>
  );
}

// Owns which source's kept drafts are open; the dialog mounts, and reads, only
// after the author asks for it.
export function RetainedDraftsHost({
  children,
}: {
  readonly children: (onView: (source: RetainedDraftsSource) => void) => React.ReactNode;
}): JSX.Element {
  const [source, setSource] = useState<RetainedDraftsSource | null>(null);
  return (
    <>
      {children(setSource)}
      {source && (
        <RetainedDraftsDialog
          source={source}
          onClose={() => {
            setSource(null);
          }}
        />
      )}
    </>
  );
}
