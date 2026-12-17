import { ArrowDownUp } from "lucide-react";
import type { JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { createTranslatorFor } from "../../../../i18n/translate";
import { DeleteIcon, EditIcon } from "../../../../shared/ui/icons/action-icons";
import { LockBadge } from "../../../../shared/ui/report-shell/lock-badge";
import type { RiskEntry } from "../../../report-sections";

const ACTION_BUTTON_CLASS =
  "flex min-h-[var(--touch-target-min)] min-w-[var(--touch-target-min)] md:min-h-[34px] md:min-w-[34px] items-center justify-center rounded-full border border-[var(--card-surface-border)] bg-[var(--color-card)] p-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-2";
const DEFAULT_ACTION_HOVER_CLASS =
  "text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-foreground)]";
const DESTRUCTIVE_ACTION_HOVER_CLASS =
  "text-[var(--color-muted-foreground)] transition-colors hover:border-[color-mix(in_srgb,var(--color-destructive)_20%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-destructive)_10%,transparent)] hover:text-[var(--color-destructive)]";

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
    <button
      type="button"
      className={`${ACTION_BUTTON_CLASS} ${DEFAULT_ACTION_HOVER_CLASS}`}
      onClick={() => onToggleSeverity(risk)}
      aria-label={
        isBlocked
          ? t("review.riskCard.downgrade", { name })
          : t("review.riskCard.escalate", { name })
      }
    >
      <ArrowDownUp className="h-4 w-4" aria-hidden="true" />
    </button>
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

export function RiskCardActions({
  risk,
  sectionAuthorName,
  locked,
  isBlocked,
  onEdit,
  onDelete,
  onToggleSeverity,
}: RiskCardActionsProps): JSX.Element | null {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  if (locked) {
    return risk.foreign === true ? (
      <div className="ml-auto flex gap-1">
        <LockBadge authorName={risk.authorName ?? sectionAuthorName} />
      </div>
    ) : null;
  }
  return (
    <div className="ml-auto flex gap-1">
      {onToggleSeverity && (
        <ToggleSeverityButton
          risk={risk}
          isBlocked={isBlocked}
          onToggleSeverity={onToggleSeverity}
        />
      )}
      <button
        type="button"
        className={`${ACTION_BUTTON_CLASS} ${DEFAULT_ACTION_HOVER_CLASS}`}
        id={
          risk.impact.trim() && risk.mitigation.trim()
            ? undefined
            : `finish-risk:${risk.stableId ?? risk.id}`
        }
        data-completion-field={risk.impact.trim() ? "-risk-mitigation" : "-risk-impact"}
        onClick={() => onEdit(risk)}
        aria-label={t("review.riskCard.edit", { name: riskDisplayName(risk, locale) })}
      >
        <EditIcon />
      </button>
      <button
        type="button"
        className={`${ACTION_BUTTON_CLASS} ${DESTRUCTIVE_ACTION_HOVER_CLASS}`}
        onClick={() => onDelete(risk.id)}
        aria-label={t("review.riskCard.delete", { name: riskDisplayName(risk, locale) })}
      >
        <DeleteIcon />
      </button>
    </div>
  );
}

interface RiskCardSummaryProps {
  readonly risk: RiskEntry;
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
        <div className="mt-0.5 break-words">
          {risk.text || (
            <em className="text-[var(--color-muted-foreground)]">{t("review.riskCard.pending")}</em>
          )}
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--color-muted-foreground)]">
            {t("review.riskCard.impact")}
          </span>
          <div className="mt-0.5 break-words text-[var(--color-muted-foreground)]">
            {risk.impact || "—"}
          </div>
        </div>
        <div>
          <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--color-muted-foreground)]">
            {t("review.riskCard.mitigation")}
          </span>
          <div className="mt-0.5 break-words text-[var(--color-muted-foreground)]">
            {risk.mitigation || "—"}
          </div>
        </div>
      </div>
    </div>
  );
}
