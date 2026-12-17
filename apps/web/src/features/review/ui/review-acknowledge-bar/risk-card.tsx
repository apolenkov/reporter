import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayList } from "../../../../shared/lib/format/stage-label";
import { reviewRecordAnchor } from "../../../../shared/ui/feedback/review-record-focus";
import { MetaRow } from "../../../../shared/ui/report-shell/meta-row";
import type { RiskEntry, StageStatus } from "../../../report-sections";
import { hasCompleteRiskDetails, unfinishedRecordLabel } from "../../../report-sections";
import { RiskCardActions, RiskCardSummary, riskDisplayName } from "./risk-card-parts";

// Keep the card wash softer than its chip while deriving every hue from the
// canonical alarm tokens.
const BLOCKED_CARD_BG = "color-mix(in srgb, var(--color-status-blocked-bg) 35%, var(--color-card))";
const AT_RISK_CARD_BG = "var(--color-status-at-risk-bg)";
const BLOCKED_CARD_BORDER = "color-mix(in srgb, var(--color-destructive) 15%, transparent)";
const AT_RISK_CARD_BORDER = "color-mix(in srgb, var(--color-status-dot-at-risk) 15%, transparent)";

interface RiskCardProps {
  readonly risk: RiskEntry;
  readonly readOnly: boolean;
  readonly sectionAuthorName?: string | undefined;
  readonly linkedProductStatus?: StageStatus | undefined;
  readonly onEdit: (risk: RiskEntry) => void;
  readonly onDelete: (id: string) => void;
  // One-click blocked <-> at-risk without the full edit dialog. Omitted on
  // read-only / foreign cards (action row is a LockBadge).
  readonly onToggleSeverity?: ((risk: RiskEntry) => void) | undefined;
}

interface RiskCardState {
  isBlocked: boolean;
  // Activity-parented rows are legitimately stage-less — no warning chip.
  isActivityRisk: boolean;
  stageTags: readonly string[];
  stageTagsLabel: string | undefined;
  needsStage: boolean;
  locked: boolean;
}

function stageTagsLabelFor(
  stageTags: readonly string[],
  isActivityRisk: boolean,
  locale: "en" | "ru",
  t: AppTranslator<"leadRecords">,
): string | undefined {
  if (stageTags.length > 0) return stageDisplayList(stageTags, locale);
  if (isActivityRisk) return t("review.riskCard.activityNoStage");
  return undefined;
}

function deriveRiskCardState({
  risk,
  readOnly,
  linkedProductStatus,
  locale,
  t,
}: {
  readonly risk: RiskEntry;
  readonly readOnly: boolean;
  readonly linkedProductStatus: RiskCardProps["linkedProductStatus"];
  readonly locale: "en" | "ru";
  readonly t: AppTranslator<"leadRecords">;
}): RiskCardState {
  const stageTags = risk.stageNames;
  // An activity-parented risk is legitimately stage-less (activities carry no
  // SDLC stage) — no warning chip, no stage nudge.
  const isActivityRisk = risk.activityId != null;
  // Product risks always carry explicit stages. Keep every selected stage
  // visible; seven SDLC chips fit better than hiding critical scope behind
  // "+N".
  const stageTagsLabel = stageTagsLabelFor(stageTags, isActivityRisk, locale, t);
  // A locked card (read-only section or foreign row) offers no edit
  // affordance, so the stage nudge — which implies an action — stays hidden.
  const locked = readOnly || risk.foreign === true;
  // Warn when the linked product is at-risk/blocked but no explicit stage is
  // selected for this risk row.
  const needsStage =
    !locked &&
    !isActivityRisk &&
    (linkedProductStatus === "at-risk" || linkedProductStatus === "blocked") &&
    stageTags.length === 0;
  return {
    isBlocked: risk.severity === "blocked",
    isActivityRisk,
    stageTags,
    stageTagsLabel,
    needsStage,
    locked,
  };
}

function RiskSeverityChip({ isBlocked }: { readonly isBlocked: boolean }) {
  const t = useTranslations("leadRecords");
  return (
    <span
      className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] px-2.5 py-0.5 text-xs font-semibold"
      style={{
        background: isBlocked ? "var(--color-status-blocked-bg)" : "var(--color-status-at-risk-bg)",
        color: isBlocked ? "var(--color-destructive)" : "var(--color-status-at-risk-fg)",
      }}
    >
      {isBlocked ? t("review.riskCard.blocked") : t("review.riskCard.atRisk")}
    </span>
  );
}

interface RiskCardHeaderProps {
  readonly risk: RiskEntry;
  readonly isBlocked: boolean;
  readonly locked: boolean;
  readonly sectionAuthorName?: string | undefined;
  readonly onEdit: (risk: RiskEntry) => void;
  readonly onDelete: (id: string) => void;
  readonly onToggleSeverity?: ((risk: RiskEntry) => void) | undefined;
}

function RiskCardHeader({
  risk,
  isBlocked,
  locked,
  sectionAuthorName,
  onEdit,
  onDelete,
  onToggleSeverity,
}: RiskCardHeaderProps) {
  const locale = useAppLocale();
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <RiskSeverityChip isBlocked={isBlocked} />
      <span className="font-[family-name:var(--font-sans)] text-sm font-semibold break-words">
        {riskDisplayName(risk, locale)}
      </span>
      <RiskCardActions
        risk={risk}
        sectionAuthorName={sectionAuthorName}
        locked={locked}
        isBlocked={isBlocked}
        onEdit={onEdit}
        onDelete={onDelete}
        onToggleSeverity={onToggleSeverity}
      />
    </div>
  );
}

export function RiskCard({
  risk,
  readOnly,
  sectionAuthorName,
  linkedProductStatus,
  onEdit,
  onDelete,
  onToggleSeverity,
}: RiskCardProps): JSX.Element {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  const state = deriveRiskCardState({
    risk,
    readOnly,
    linkedProductStatus,
    locale,
    t,
  });

  return (
    <div
      data-testid="risk-card"
      id={reviewRecordAnchor("risk", risk.id)}
      tabIndex={-1}
      className="rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      style={{
        background: state.isBlocked ? BLOCKED_CARD_BG : AT_RISK_CARD_BG,
        border: `1px solid ${state.isBlocked ? BLOCKED_CARD_BORDER : AT_RISK_CARD_BORDER}`,
      }}
    >
      <RiskCardHeader
        risk={risk}
        isBlocked={state.isBlocked}
        locked={state.locked}
        sectionAuthorName={sectionAuthorName}
        onEdit={onEdit}
        onDelete={onDelete}
        onToggleSeverity={onToggleSeverity}
      />
      <RiskCardSummary risk={risk} />
      {!hasCompleteRiskDetails(risk) && (
        <p
          data-testid="risk-unfinished-note"
          className="mt-2 text-xs font-semibold text-[var(--color-status-at-risk-fg)]"
        >
          {t("review.riskCard.unfinishedNote", {
            label: unfinishedRecordLabel(risk.draftSaveState, locale),
          })}
        </p>
      )}
      {state.needsStage && (
        <p className="mt-2 text-xs font-semibold text-[var(--color-status-at-risk-fg)]">
          {t("review.riskCard.selectStage")}
        </p>
      )}
      <MetaRow
        authorName={risk.authorName ?? sectionAuthorName}
        stageTags={state.stageTags}
        {...(state.stageTagsLabel
          ? { ariaLabel: t("review.riskCard.stagesAria", { stages: state.stageTagsLabel }) }
          : {})}
        foreign={risk.foreign === true}
      />
    </div>
  );
}
