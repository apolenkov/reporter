import { Badge } from "@weeklyreport/ui/components/ui/badge";
import { Button } from "@weeklyreport/ui/components/ui/button";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../i18n/provider";
import { formatTimestampShort } from "../../../shared/lib/format/format-date";
import { shortItemLabel } from "../../../shared/lib/format/short-label";
import { stageDisplayList } from "../../../shared/lib/format/stage/stage-label";
import { reviewRecordAnchor } from "../../../shared/ui/feedback/review-record-focus";
import { DeleteIcon, EditIcon } from "../../../shared/ui/icons/action-icons";
import { LockBadge } from "../../../shared/ui/report-shell/lock-badge";
import { MetaRow } from "../../../shared/ui/report-shell/meta-row";
import { HintTooltip } from "../../../shared/ui/report-shell/reason-tooltip";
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
  { stageNames, activityId }: DecisionEntry,
  locale: "en" | "ru",
  t: AppTranslator<"leadPeriod">,
): string | undefined {
  if (stageNames.length > 0) {
    return t("decision.stagesAria", { stages: stageDisplayList(stageNames, locale) });
  }
  return activityId != null ? t("decision.stagesActivity") : undefined;
}

// The amber deadline chip has no design token yet; naming it keeps the raw
// values to one site.
const DUE_CHIP_CLASS = "gap-1";
const INVALID_DUE_CHIP_CLASS =
  "gap-1 bg-[color-mix(in_srgb,var(--color-destructive)_10%,transparent)] text-[var(--color-destructive)]";

function DueChip({ deadline }: { readonly deadline: string }) {
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  const formatted = formatDeadline(deadline, locale);
  if (formatted === null) {
    return (
      <Badge tone="plain" className={INVALID_DUE_CHIP_CLASS} role="alert">
        {t("decision.dueUnavailable")}
      </Badge>
    );
  }
  return (
    <Badge tone="atRisk" className={DUE_CHIP_CLASS}>
      {t("decision.due", { date: formatted })}
    </Badge>
  );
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
      <HintTooltip content={decision.productName}>
        <Badge tone="primary" className="min-w-0 max-w-full gap-1">
          <span className="min-w-0 truncate">{decision.productName}</span>
        </Badge>
      </HintTooltip>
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

function UnfinishedDecisionNote({ decision }: { readonly decision: DecisionEntry }) {
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  return (
    <p
      data-testid="decision-unfinished-note"
      className="mt-2 text-compact font-semibold text-[var(--color-status-at-risk-fg)]"
    >
      {t("decision.unfinishedNote", {
        label: unfinishedRecordLabel(decision.draftSaveState, locale),
      })}
    </p>
  );
}

export function DecisionCard(props: DecisionCardProps): JSX.Element {
  const t = useTranslations("leadPeriod");
  const locale = useAppLocale();
  const { decision } = props;
  const stageAriaLabel = stagesAriaLabel(decision, locale, t);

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
      {decision.impact.trim().length === 0 && <UnfinishedDecisionNote decision={decision} />}
      <MetaRow
        authorName={decision.owner}
        stageTags={decision.stageNames}
        {...(stageAriaLabel ? { ariaLabel: stageAriaLabel } : {})}
        foreign={false}
      />
    </div>
  );
}

type DecisionEditButtonProps = Pick<DecisionCardProps, "decision" | "onEdit">;

function DecisionEditButton({ decision, onEdit }: DecisionEditButtonProps) {
  const t = useTranslations("leadPeriod");
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      id={
        decision.impact.trim() ? undefined : `finish-decision:${decision.stableId ?? decision.id}`
      }
      data-completion-field={decision.impact.trim() ? undefined : "dec-impact"}
      onClick={() => {
        onEdit(decision);
      }}
      aria-label={t("decision.editAria", { text: shortItemLabel(decision.text) })}
      data-record-stable-id={decision.stableId}
    >
      <EditIcon />
    </Button>
  );
}

type DecisionDeleteButtonProps = Pick<DecisionCardProps, "decision" | "onDelete">;

function DecisionDeleteButton({ decision, onDelete }: DecisionDeleteButtonProps) {
  const t = useTranslations("leadPeriod");
  return (
    <Button
      type="button"
      variant="destructive-outline"
      size="icon-sm"
      onClick={() => {
        onDelete(decision.id);
      }}
      aria-label={t("decision.deleteAria", { name: decision.productName })}
    >
      <DeleteIcon />
    </Button>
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
      <DecisionEditButton decision={decision} onEdit={onEdit} />
      {!publishedLocked && <DecisionDeleteButton decision={decision} onDelete={onDelete} />}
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
