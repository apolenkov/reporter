"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { useTranslations } from "../../../i18n/provider";
import { isModifiedNavigation } from "../feedback/modified-navigation";
import { revealAndFocus } from "../feedback/reveal-and-focus";
import { reviewRecordAnchor } from "../feedback/review-record-focus";

interface SummaryRecord {
  readonly id: string;
  readonly stableId?: string | undefined;
  readonly text: string;
  readonly impact: string;
  readonly mitigation?: string;
  readonly activityName?: string | undefined;
  readonly productName: string;
  readonly foreign?: boolean | undefined;
}

function completionField(kind: "risk" | "decision", impact: string): string {
  if (kind === "decision") return "dec-impact";
  return impact.trim() ? "-risk-mitigation" : "-risk-impact";
}

function EditRecordButton<T extends SummaryRecord>({
  record,
  kind,
  onEdit,
}: {
  readonly record: T;
  readonly kind: "risk" | "decision";
  readonly onEdit: (record: T) => void;
}): JSX.Element {
  const t = useTranslations("leadRecords");
  return (
    <Button
      variant="bare"
      type="button"
      onClick={() => onEdit(record)}
      aria-label={t("shared.feedback.editRecordAria", {
        kind:
          kind === "risk" ? t("shared.feedback.kinds.risk") : t("shared.feedback.kinds.decision"),
        text: record.text,
      })}
      className="min-h-11 text-left font-medium underline decoration-dotted underline-offset-4"
    >
      {record.text}
    </Button>
  );
}

export function RecordSummary<T extends SummaryRecord>({
  records,
  kind,
  incompleteLabel,
  onEdit,
}: {
  readonly incompleteLabel: (record: T) => string;
  readonly records: readonly T[];
  readonly kind: "risk" | "decision";
  readonly onEdit: ((record: T) => void) | undefined;
}): JSX.Element {
  const t = useTranslations("leadRecords");
  return (
    <ul className="divide-y divide-border">
      {records.map((record) => {
        const identity = `${kind}:${record.stableId ?? record.id}`;
        const targetId = `show-in-report:${identity}`;
        const missing = !record.impact.trim() || record.mitigation?.trim() === "";
        return (
          <li
            key={record.id}
            id={reviewRecordAnchor(kind, record.id)}
            tabIndex={-1}
            className="flex flex-wrap items-center gap-x-3 py-2 text-sm"
          >
            {onEdit && !record.foreign && !missing ? (
              <EditRecordButton record={record} kind={kind} onEdit={onEdit} />
            ) : (
              <span className="font-medium">{record.text}</span>
            )}
            <span className="text-muted-foreground">
              {record.activityName ?? record.productName}
            </span>
            {missing && <span>{incompleteLabel(record)}</span>}
            <a
              href={`#${targetId}`}
              className="min-h-11 content-center text-primary underline"
              aria-label={t("shared.feedback.showInReportAria", { text: record.text })}
              onClick={(event) => {
                if (isModifiedNavigation(event)) return;
                const target = document.getElementById(targetId);
                if (target) event.preventDefault();
                revealAndFocus(target, {
                  scope: target?.closest("article") ?? null,
                });
              }}
            >
              {t("shared.feedback.showInReport")}
            </a>
            {onEdit && !record.foreign && missing && (
              <Button
                variant="bare"
                type="button"
                id={`finish-${identity}`}
                data-completion-field={completionField(kind, record.impact)}
                className="min-h-11 text-primary underline"
                onClick={() => onEdit(record)}
              >
                {t("shared.feedback.completeDetails")}
              </Button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
