import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { formatTimestampShort } from "../../../shared/lib/format/format-date";
import { shortItemLabel } from "../../../shared/lib/format/short-label";
import { stageDisplayList } from "../../../shared/lib/format/stage-label";
import { reviewRecordAnchor } from "../../../shared/ui/feedback/review-record-focus";
import { DeleteIcon, EditIcon } from "../../../shared/ui/icons/action-icons";
import { LockBadge } from "../../../shared/ui/report-shell/lock-badge";
import { MetaRow } from "../../../shared/ui/report-shell/meta-row";
import type { DecisionEntry } from "../../report-sections";
import { PublishedRecordMarker, unfinishedRecordLabel } from "../../report-sections";

function formatDeadline(iso: string | null, locale: "en" | "ru"): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : formatTimestampShort(date, locale);
}

interface DecisionCardProps {
  readonly decision: DecisionEntry;
  readonly readOnly: boolean;
  readonly publishedLocked: boolean;
  readonly onEdit: (decision: DecisionEntry) => void;
  readonly onDelete: (id: string) => void;
}

function stagesAriaLabel(
  stageTags: readonly string[],
  activityId: string | null | undefined,
  locale: "en" | "ru",
  t: AppTranslator<"leadPeriod">,
): string | undefined {
  if (stageTags.length > 0) {
    return t("decision.stagesAria", { stages: stageDisplayList(stageTags, locale) });
  }
  return activityId != null ? t("decision.stagesActivity") : undefined;
}

// The amber deadline chip and the icon-button hairline/destructive-hover ramp
// have no design token yet; naming them keeps the raw values to one site each.
const DUE_CHIP_CLASS =
  "inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--color-status-at-risk-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-status-at-risk-fg)]";
const INVALID_DUE_CHIP_CLASS =
  "inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[color-mix(in_srgb,var(--color-destructive)_10%,transparent)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-destructive)]";
const ICON_BUTTON_CLASS =
  "flex min-h-[var(--touch-target-min)] min-w-[var(--touch-target-min)] md:min-h-[34px] md:min-w-[34px] items-center justify-center rounded-full border border-[var(--card-surface-border)] bg-[var(--color-card)] p-1.5";
const EDIT_BUTTON_CLASS = `${ICON_BUTTON_CLASS} text-[var(--color-muted-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-foreground)]`;
const DELETE_BUTTON_CLASS = `${ICON_BUTTON_CLASS} text-[var(--color-muted-foreground)] transition-colors hover:border-[color-mix(in_srgb,var(--color-destructive)_20%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-destructive)_10%,transparent)] hover:text-[var(--color-destructive)]`;

function DueChip({ deadline }: { readonly deadline: string }) {
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  const formatted = formatDeadline(deadline, locale);
  if (formatted === null) {
    return (
      <span className={INVALID_DUE_CHIP_CLASS} role="alert">
        {t("decision.dueUnavailable")}
      </span>
    );
  }
  return <span className={DUE_CHIP_CLASS}>{t("decision.due", { date: formatted })}</span>;
}

function DecisionCardHeader({
  decision,
  readOnly,
  publishedLocked,
  onEdit,
  onDelete,
}: DecisionCardProps) {
  return (
    <div className="mb-2 flex flex-wrap items-center gap-2">
      <span
        className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--color-primary)]/40 px-2.5 py-0.5 text-xs font-semibold text-[var(--color-primary)]"
        title={decision.productName}
      >
        <span className="min-w-0 truncate">{decision.productName}</span>
      </span>
      {decision.deadline && <DueChip deadline={decision.deadline} />}
      {publishedLocked && <PublishedRecordMarker />}
      <DecisionCardActions
        decision={decision}
        readOnly={readOnly}
        publishedLocked={publishedLocked}
        onEdit={onEdit}
        onDelete={onDelete}
      />
    </div>
  );
}

export function DecisionCard(props: DecisionCardProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  const { decision } = props;
  const stageTags = decision.stageNames;
  const stageAriaLabel = stagesAriaLabel(stageTags, decision.activityId, locale, t);

  return (
    <div
      id={reviewRecordAnchor("decision", decision.id)}
      tabIndex={-1}
      className="rounded-lg p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      style={{
        background: "var(--color-background)",
      }}
    >
      <DecisionCardHeader {...props} />
      <DecisionCardBody text={decision.text} impact={decision.impact} />
      {decision.impact.trim().length === 0 && (
        <p
          data-testid="decision-unfinished-note"
          className="mt-2 text-compact font-semibold text-[var(--color-status-at-risk-fg)]"
        >
          {t("decision.unfinishedNote", {
            label: unfinishedRecordLabel(decision.draftSaveState, locale),
          })}
        </p>
      )}
      <MetaRow
        authorName={decision.owner}
        stageTags={stageTags}
        {...(stageAriaLabel ? { ariaLabel: stageAriaLabel } : {})}
        foreign={false}
      />
    </div>
  );
}

// Own editable decision gets edit/delete; a foreign one gets the owner lock
// badge; a read-only own decision gets neither.
function DecisionCardActions({
  decision,
  readOnly,
  publishedLocked,
  onEdit,
  onDelete,
}: DecisionCardProps) {
  const t = useTranslations("leadPeriod");
  if (decision.foreign === true) {
    return (
      <div className="ml-auto flex gap-1">
        <LockBadge authorName={decision.owner} />
      </div>
    );
  }
  if (readOnly) return null;
  return (
    <div className="ml-auto flex gap-1">
      <button
        type="button"
        className={EDIT_BUTTON_CLASS}
        id={
          decision.impact.trim() ? undefined : `finish-decision:${decision.stableId ?? decision.id}`
        }
        data-completion-field={decision.impact.trim() ? undefined : "dec-impact"}
        onClick={() => onEdit(decision)}
        aria-label={t("decision.editAria", { text: shortItemLabel(decision.text) })}
        data-record-stable-id={decision.stableId}
      >
        <EditIcon />
      </button>
      {!publishedLocked && (
        <button
          type="button"
          className={DELETE_BUTTON_CLASS}
          onClick={() => onDelete(decision.id)}
          aria-label={t("decision.deleteAria", { name: decision.productName })}
        >
          <DeleteIcon />
        </button>
      )}
    </div>
  );
}

function DecisionCardBody({ text, impact }: { readonly text: string; readonly impact: string }) {
  const t = useTranslations("leadPeriod");
  return (
    <div className="space-y-2 text-sm text-[var(--color-foreground)]">
      <div>
        <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--color-muted-foreground)]">
          {t("decision.bodyDecision")}
        </span>
        <div className="mt-0.5 break-words">
          {text || (
            <em className="text-[var(--color-muted-foreground)]">{t("decision.pending")}</em>
          )}
        </div>
      </div>
      <div>
        <span className="text-xs font-semibold uppercase tracking-[0.06em] text-[var(--color-muted-foreground)]">
          {t("decision.bodyImpact")}
        </span>
        <div className="mt-0.5 break-words text-[var(--color-muted-foreground)]">
          {impact || "—"}
        </div>
      </div>
    </div>
  );
}
