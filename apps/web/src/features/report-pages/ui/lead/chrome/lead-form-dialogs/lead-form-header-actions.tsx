"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { Clock } from "lucide-react";
import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { isLead } from "../../../../../../shared/lib/auth/role-predicates";
import { DocumentActionGroup } from "../../../../../../shared/ui/report-shell/report-breadcrumb/report-toolbar";
import { FillFromButton } from "../../../../../period";
import type { LeadFormLoadedViewModel } from "../../../../../report-sections";
import {
  type LeadCompletionActionContract,
  LeadCompletionActions,
} from "../lead-completion-actions";
import { OfflineSaveNotice } from "../lead-form-toolbar-layout/offline-save-notice";
import { HeaderStatusBadge } from "../lead-report-header/lead-header-status-badge";
import { LeadReportTitleBlock } from "../lead-report-header/lead-report-title-block";
import { LEAD_HEADER_ROW_CLASS, LEAD_HEADER_TITLE_CLASS } from "./lead-form-header-layout";

export interface LeadFormHeaderWriteActions {
  readonly fillFromPending: boolean;
  readonly handleFillFrom: (sourceSectionId: string) => void;
  readonly reopenPending: boolean;
  readonly openReopenDialog: () => void;
  readonly revokePending: boolean;
  readonly handleRevoke: () => void;
}

interface LeadFormHeaderActionsProps {
  readonly pendingInput?: boolean | undefined;
  readonly viewModel: LeadFormLoadedViewModel;
  readonly writeActions: LeadFormHeaderWriteActions;
  readonly completionActions: LeadCompletionActionContract;
  readonly isSubmitted: boolean;
  readonly periodLabel?: string | undefined;
}

function ToolbarSecondaryButton({
  label,
  title,
  disabled,
  onClick,
}: {
  readonly label: string;
  readonly title: string;
  readonly disabled: boolean;
  readonly onClick: () => void;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={disabled}
      title={title}
    >
      {label}
    </Button>
  );
}

function RevokeSectionButton({
  writeActions,
}: {
  readonly writeActions: LeadFormHeaderWriteActions;
}) {
  const t = useTranslations("leadHeader");
  return (
    <ToolbarSecondaryButton
      label={t("header.revoke")}
      title={t("header.revokeTitle")}
      onClick={writeActions.handleRevoke}
      disabled={writeActions.revokePending}
    />
  );
}

// Status pill, not a disabled action: icon + status role keep it from
// reading as the third repetition of the header's Submitted badge (R30).
function ReopenRequestedPill() {
  const t = useTranslations("leadHeader");
  return (
    <span
      role="status"
      className="inline-flex h-[var(--toolbar-control-h)] items-center gap-1.5 rounded-[var(--radius-pill)] bg-[var(--color-muted)] px-4 text-sm font-semibold text-[var(--color-muted-foreground)]"
    >
      <Clock aria-hidden="true" className="size-3.5" />
      {t("header.reopenRequested")}
    </span>
  );
}

export interface SubmittedSectionActionGate {
  readonly authorRole: LeadFormLoadedViewModel["currentUser"]["authorRole"];
  readonly canRequestReopen: boolean;
  readonly hasPendingReopen: boolean;
}

// Headers that must know whether this control paints anything (the pinned
// phone bar, for one) read this instead of guessing from the element tree.
/** True when SubmittedSectionAction shows a control or a status pill. */
export function submittedSectionActionVisible({
  authorRole,
  canRequestReopen,
  hasPendingReopen,
}: SubmittedSectionActionGate): boolean {
  return !isLead(authorRole) || hasPendingReopen || canRequestReopen;
}

// A lead can only ask the Head to unlock; head/admin revoke directly. Both
// gates are server-computed — the client never rebuilds the policy.
export function SubmittedSectionAction({
  authorRole,
  canRequestReopen,
  hasPendingReopen,
  writeActions,
}: SubmittedSectionActionGate & {
  readonly writeActions: LeadFormHeaderWriteActions;
}): JSX.Element | null {
  const t = useTranslations("leadHeader");
  if (!isLead(authorRole)) return <RevokeSectionButton writeActions={writeActions} />;
  if (hasPendingReopen) return <ReopenRequestedPill />;
  if (!canRequestReopen) return null;
  return (
    <ToolbarSecondaryButton
      label={t("header.requestReopen")}
      title={t("header.requestReopenTitle")}
      onClick={writeActions.openReopenDialog}
      disabled={writeActions.reopenPending}
    />
  );
}

type HeaderToolbarProps = LeadFormHeaderActionsProps;

function DraftFillFromButton({
  viewModel,
  writeActions,
}: Pick<HeaderToolbarProps, "viewModel" | "writeActions">) {
  const t = useTranslations("leadHeader");
  return (
    <FillFromButton
      periods={viewModel.visiblePeriods}
      archivedHidden={viewModel.archivedHidden}
      disabled={writeActions.fillFromPending}
      lockedReason={viewModel.fillFromLocked ? t("header.fillFromLocked") : undefined}
      onFillFrom={writeActions.handleFillFrom}
    />
  );
}

// Mutating actions hide on read-only; green stays the sole forward primary.
function HeaderActionToolbar(props: HeaderToolbarProps) {
  const { viewModel, writeActions, completionActions } = props;
  const t = useTranslations("leadHeader");
  const canEditDraft = !viewModel.isReadOnly;
  const canMutateSubmittedSection = props.isSubmitted;
  return (
    <DocumentActionGroup>
      {canEditDraft && <DraftFillFromButton viewModel={viewModel} writeActions={writeActions} />}
      {canMutateSubmittedSection && (
        <SubmittedSectionAction
          authorRole={viewModel.currentUser.authorRole}
          canRequestReopen={viewModel.canRequestReopen}
          hasPendingReopen={viewModel.hasPendingReopen}
          writeActions={writeActions}
        />
      )}
      {canEditDraft && (
        <LeadCompletionActions {...completionActions} label={t("header.completionActionsLabel")} />
      )}
    </DocumentActionGroup>
  );
}

function HeaderTitleRow(header: LeadFormHeaderActionsProps) {
  return (
    <div className={LEAD_HEADER_TITLE_CLASS}>
      <LeadReportTitleBlock
        periodLabel={header.periodLabel}
        isReadOnly={header.viewModel.isReadOnly}
        viewModel={header.viewModel}
        isSubmitted={header.isSubmitted}
      />
      <OfflineSaveNotice saving={header.completionActions.autosave.isInFlight} />
      <HeaderStatusBadge
        isSubmitted={header.isSubmitted}
        isReadOnly={header.viewModel.isReadOnly}
        autosave={header.completionActions.autosave}
        pendingInput={header.pendingInput}
      />
    </div>
  );
}

export function LeadFormHeaderActions(props: LeadFormHeaderActionsProps): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <header
      data-layout-key="lead-report-header"
      data-layout-stability="position-size"
      className={LEAD_HEADER_ROW_CLASS}
    >
      <HeaderTitleRow {...props} />
      <fieldset disabled={props.pendingInput} className="min-w-0 border-0 p-0">
        <legend className="sr-only">{t("header.actionsLegend")}</legend>
        <HeaderActionToolbar {...props} />
        {props.pendingInput ? (
          <p className="mt-1 text-compact text-[var(--color-muted-foreground)]">
            {t("header.pendingInputHint")}
          </p>
        ) : null}
      </fieldset>
    </header>
  );
}
