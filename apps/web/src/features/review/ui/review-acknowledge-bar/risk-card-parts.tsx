import { Button } from "@weeklyreport/ui/components/ui/button";
import { ArrowDownUp } from "lucide-react";
import type { JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { DeleteIcon, EditIcon } from "../../../../shared/ui/icons/action-icons";
import { LockBadge } from "../../../../shared/ui/report-shell/lock-badge";
import type { RiskEntry } from "../../../report-sections";

interface ToggleSeverityButtonProps {
  readonly risk: RiskEntry;
  readonly isBlocked: boolean;
  readonly onToggleSeverity: (risk: RiskEntry) => void;
}

// productName can be blank for activity-parented rows; the "Unknown" placeholder
// follows lead-surface-name-resolution and keeps labels from dangling ("Edit risk for ").
export function riskDisplayName(risk: RiskEntry, locale: AppLocale = "en"): string {
  const name = risk.productName.trim();
  return name === "" ? createTranslatorFor(locale, "leadRecords")("review.riskCard.unknown") : name;
}

// Severity flips both ways from one control; the label states the destination.
function ToggleSeverityButton({ risk, isBlocked, onToggleSeverity }: ToggleSeverityButtonProps) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  const name = riskDisplayName(risk, locale);
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      onClick={() => {
        onToggleSeverity(risk);
      }}
      aria-label={
        isBlocked
          ? t("review.riskCard.downgrade", { name })
          : t("review.riskCard.escalate", { name })
      }
    >
      <ArrowDownUp className="h-4 w-4" aria-hidden="true" />
    </Button>
  );
}

interface RiskCardActionsProps {
  readonly risk: RiskEntry;
  readonly sectionAuthorName?: string | undefined;
  readonly locked: boolean;
  readonly isBlocked: boolean;
  readonly onEdit: (risk: RiskEntry) => void;
  readonly onDelete: (id: string) => void;
  readonly onToggleSeverity?: ((risk: RiskEntry) => void) | undefined;
}

type RiskButtonProps = Pick<RiskCardActionsProps, "risk" | "onEdit">;

function EditRiskButton({ risk, onEdit }: RiskButtonProps) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      id={
        risk.impact.trim() && risk.mitigation.trim()
          ? undefined
          : `finish-risk:${risk.stableId ?? risk.id}`
      }
      data-completion-field={risk.impact.trim() ? "-risk-mitigation" : "-risk-impact"}
      onClick={() => {
        onEdit(risk);
      }}
      aria-label={t("review.riskCard.edit", { name: riskDisplayName(risk, locale) })}
    >
      <EditIcon />
    </Button>
  );
}

function DeleteRiskButton({ risk, onDelete }: Pick<RiskCardActionsProps, "risk" | "onDelete">) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  return (
    <Button
      type="button"
      variant="destructive-outline"
      size="icon-sm"
      onClick={() => {
        onDelete(risk.id);
      }}
      aria-label={t("review.riskCard.delete", { name: riskDisplayName(risk, locale) })}
    >
      <DeleteIcon />
    </Button>
  );
}

function ForeignRiskBadge({
  risk,
  sectionAuthorName,
}: Pick<RiskCardActionsProps, "risk" | "sectionAuthorName">) {
  return risk.foreign === true ? (
    <div className="ml-auto flex gap-1">
      <LockBadge authorName={risk.authorName ?? sectionAuthorName} />
    </div>
  ) : null;
}

export function RiskCardActions({
  risk,
  sectionAuthorName,
  locked,
  isBlocked,
  onEdit,
  onDelete,
  onToggleSeverity,
}: RiskCardActionsProps): JSX.Element | null {
  if (locked) return <ForeignRiskBadge risk={risk} sectionAuthorName={sectionAuthorName} />;
  return (
    <div className="ml-auto flex gap-1">
      {onToggleSeverity && (
        <ToggleSeverityButton
          risk={risk}
          isBlocked={isBlocked}
          onToggleSeverity={onToggleSeverity}
        />
      )}
      <EditRiskButton risk={risk} onEdit={onEdit} />
      <DeleteRiskButton risk={risk} onDelete={onDelete} />
    </div>
  );
}

interface RiskCardSummaryProps {
  readonly risk: RiskEntry;
}

function RiskDetail({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div>
      <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--color-muted-foreground)]">
        {label}
      </span>
      <div className="mt-0.5 break-words hyphens-auto text-[var(--color-muted-foreground)]">
        {value || "—"}
      </div>
    </div>
  );
}

// Risk prose and stage assignments are edited through the dialog.
export function RiskCardSummary({ risk }: RiskCardSummaryProps): JSX.Element {
  const t = useTranslations("leadRecords");
  return (
    <div className="space-y-2 text-sm text-[var(--color-foreground)]">
      <div>
        <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--color-muted-foreground)]">
          {t("review.riskCard.risk")}
        </span>
        <div className="mt-0.5 break-words hyphens-auto">
          {risk.text || (
            <em className="text-[var(--color-muted-foreground)]">{t("review.riskCard.pending")}</em>
          )}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <RiskDetail label={t("review.riskCard.impact")} value={risk.impact} />
        <RiskDetail label={t("review.riskCard.mitigation")} value={risk.mitigation} />
      </div>
    </div>
  );
}
