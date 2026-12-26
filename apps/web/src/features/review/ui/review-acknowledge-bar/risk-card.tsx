import { Badge } from "@weeklyreport/ui/components/ui/badge";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { stageDisplayList } from "../../../../shared/lib/format/stage/stage-label";
import { reviewRecordAnchor } from "../../../../shared/ui/feedback/review-record-focus";
import { StatusGlyph } from "../../../../shared/ui/feedback/slide-status-badge";
import { WholeWords } from "../../../../shared/ui/layout/whole-words";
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
  risk: RiskEntry,
  locale: "en" | "ru",
  t: AppTranslator<"leadRecords">,
): string | undefined {
  // Product risks always carry explicit stages. Keep every selected stage
  // visible; seven SDLC chips fit better than hiding critical scope behind
  // "+N".
  if (risk.stageNames.length > 0) return stageDisplayList(risk.stageNames, locale);
  if (risk.activityId != null) return t("review.riskCard.activityNoStage");
  return undefined;
}

// Warn when the linked product is at-risk/blocked but no explicit stage is
// selected for this risk row. An activity-parented risk is legitimately
// stage-less, and a locked card offers no action.
function needsStageNudge(
  risk: RiskEntry,
  locked: boolean,
  linkedProductStatus: StageStatus | undefined,
): boolean {
  return (
    !locked &&
    risk.activityId == null &&
    (linkedProductStatus === "at-risk" || linkedProductStatus === "blocked") &&
    risk.stageNames.length === 0
  );
}

interface RiskCardStateInput {
  readonly risk: RiskEntry;
  readonly readOnly: boolean;
  readonly linkedProductStatus: RiskCardProps["linkedProductStatus"];
  readonly locale: "en" | "ru";
  readonly t: AppTranslator<"leadRecords">;
}

function deriveRiskCardState({
  risk,
  readOnly,
  linkedProductStatus,
  locale,
  t,
}: RiskCardStateInput): RiskCardState {
  // A locked card (read-only section or foreign row) offers no edit
  // affordance, so the stage nudge — which implies an action — stays hidden.
  const locked = readOnly || risk.foreign === true;
  return {
    isBlocked: risk.severity === "blocked",
    // An activity-parented risk is legitimately stage-less (activities carry no
    // SDLC stage) — no warning chip, no stage nudge.
    isActivityRisk: risk.activityId != null,
    stageTags: risk.stageNames,
    stageTagsLabel: stageTagsLabelFor(risk, locale, t),
    needsStage: needsStageNudge(risk, locked, linkedProductStatus),
    locked,
  };
}

function RiskSeverityChip({ isBlocked }: { readonly isBlocked: boolean }) {
  const t = useTranslations("leadRecords");
  return (
    <Badge tone={isBlocked ? "blocked" : "atRisk"} className="gap-1">
      <StatusGlyph status={isBlocked ? "blocked" : "at-risk"} className="size-3" />
      {isBlocked ? t("review.riskCard.blocked") : t("review.riskCard.atRisk")}
    </Badge>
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
      <span className="text-sm font-semibold break-words">
        <WholeWords text={riskDisplayName(risk, locale)} />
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

function RiskCardNotes({
  risk,
  needsStage,
}: {
  readonly risk: RiskEntry;
  readonly needsStage: boolean;
}) {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  return (
    <>
      {!hasCompleteRiskDetails(risk) && (
        <p
          data-testid="risk-unfinished-note"
          className="mt-2 text-compact font-semibold text-[var(--color-status-at-risk-fg)]"
        >
          {t("review.riskCard.unfinishedNote", {
            label: unfinishedRecordLabel(risk.draftSaveState, locale),
          })}
        </p>
      )}
      {needsStage && (
        <p className="mt-2 text-compact font-semibold text-[var(--color-status-at-risk-fg)]">
          {t("review.riskCard.selectStage")}
        </p>
      )}
    </>
  );
}

interface RiskCardMetaProps {
  readonly risk: RiskEntry;
  readonly sectionAuthorName: string | undefined;
  readonly state: RiskCardState;
}

function RiskCardMeta({ risk, sectionAuthorName, state }: RiskCardMetaProps) {
  const t = useTranslations("leadRecords");
  return (
    <MetaRow
      authorName={risk.authorName ?? sectionAuthorName}
      stageTags={state.stageTags}
      {...(state.stageTagsLabel
        ? { ariaLabel: t("review.riskCard.stagesAria", { stages: state.stageTagsLabel }) }
        : {})}
      foreign={risk.foreign === true}
    />
  );
}

function riskCardStyle(isBlocked: boolean) {
  return {
    background: isBlocked ? BLOCKED_CARD_BG : AT_RISK_CARD_BG,
    border: `1px solid ${isBlocked ? BLOCKED_CARD_BORDER : AT_RISK_CARD_BORDER}`,
  };
}

export function RiskCard(props: RiskCardProps): JSX.Element {
  const t = useTranslations("leadRecords");
  const locale = useAppLocale();
  const { risk, readOnly, sectionAuthorName, linkedProductStatus } = props;
  const state = deriveRiskCardState({ risk, readOnly, linkedProductStatus, locale, t });

  return (
    <div
      data-testid="risk-card"
      id={reviewRecordAnchor("risk", risk.id)}
      tabIndex={-1}
      className="rounded-xl p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      style={riskCardStyle(state.isBlocked)}
    >
      <RiskCardHeader
        risk={risk}
        isBlocked={state.isBlocked}
        locked={state.locked}
        sectionAuthorName={sectionAuthorName}
        onEdit={props.onEdit}
        onDelete={props.onDelete}
        onToggleSeverity={props.onToggleSeverity}
      />
      <RiskCardSummary risk={risk} />
      <RiskCardNotes risk={risk} needsStage={state.needsStage} />
      <RiskCardMeta risk={risk} sectionAuthorName={sectionAuthorName} state={state} />
    </div>
  );
}
