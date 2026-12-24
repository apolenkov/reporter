"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import {
  Circle,
  CircleCheck,
  Clock,
  type LucideIcon,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { isLead } from "../../../../../../shared/lib/auth/role-predicates";
import { useOrganizationTimeZone } from "../../../../../../shared/lib/auth/session-provider";
import { DocumentActionGroup } from "../../../../../../shared/ui/report-shell/report-breadcrumb/report-toolbar";
import { FillFromButton } from "../../../../../period";
import type { LeadFormLoadedViewModel } from "../../../../../report-sections";
import { formatAutosaveLabel } from "../format-autosave-label";
import {
  type LeadCompletionActionContract,
  LeadCompletionActions,
} from "../lead-completion-actions";
import { OfflineSaveNotice } from "../lead-form-toolbar-layout/offline-save-notice";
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
  readonly isSlidesMode: boolean;
  readonly isForeignSlidesDeck: boolean;
  readonly isSubmitted: boolean;
  readonly periodLabel?: string | undefined;
}

type HeaderAutosave = LeadCompletionActionContract["autosave"];

// Decorative state icons are aria-hidden so screen readers get the words only.
const AUTOSAVE_ICON: Partial<Record<HeaderAutosave["state"], LucideIcon>> = {
  saving: RefreshCw,
  pending: Circle,
  error: TriangleAlert,
};

function AutosaveBadge({ autosave }: { readonly autosave: HeaderAutosave }) {
  const locale = useAppLocale();
  const timeZone = useOrganizationTimeZone();
  const toneClassName =
    autosave.state === "error"
      ? "bg-[var(--color-status-blocked-bg)] text-[var(--color-destructive)]"
      : "bg-[var(--color-success)] text-[var(--color-primary)]";

  const Icon = AUTOSAVE_ICON[autosave.state];

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1 rounded-[var(--radius-pill)] px-2.5 py-1 text-xs font-semibold ${toneClassName}`}
    >
      {Icon ? <Icon aria-hidden="true" className="size-3" /> : null}
      {formatAutosaveLabel(autosave, locale, timeZone)}
    </span>
  );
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

// A lead can only ask the Head to unlock; head/admin revoke directly. Both
// gates are server-computed — the client never rebuilds the policy.
export function SubmittedSectionAction({
  authorRole,
  canRequestReopen,
  hasPendingReopen,
  writeActions,
}: {
  readonly authorRole: LeadFormLoadedViewModel["currentUser"]["authorRole"];
  readonly canRequestReopen: boolean;
  readonly hasPendingReopen: boolean;
  readonly writeActions: LeadFormHeaderWriteActions;
}): JSX.Element | null {
  const t = useTranslations("leadHeader");
  if (!isLead(authorRole)) {
    return (
      <ToolbarSecondaryButton
        label={t("header.revoke")}
        title={t("header.revokeTitle")}
        onClick={writeActions.handleRevoke}
        disabled={writeActions.revokePending}
      />
    );
  }
  if (hasPendingReopen) {
    // Status pill, not a disabled action: icon + status role keep it from
    // reading as the third repetition of the header's Submitted badge (R30).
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

function HeaderStatusBadge({
  isSubmitted,
  isReadOnly,
  autosave,
  pendingInput,
}: {
  readonly pendingInput?: boolean | undefined;
  readonly isSubmitted: boolean;
  readonly isReadOnly: boolean;
  readonly autosave: HeaderAutosave;
}) {
  const t = useTranslations("leadHeader");
  // Light-teal success badge reads as progress, not a locked signal.
  if (isSubmitted) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--color-success)] px-2.5 py-1 text-xs font-semibold text-[var(--color-brand-accent)]">
        <CircleCheck aria-hidden="true" className="size-3" />
        {t("header.submitted")}
      </span>
    );
  }
  if (isReadOnly) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--color-muted)] px-2.5 py-1 text-xs font-semibold text-[var(--color-muted-foreground)]">
        {t("header.readOnly")}
      </span>
    );
  }
  // A locked section outranks an open update: its badge must not read as editable.
  if (pendingInput) {
    return (
      <span className="text-xs font-medium text-[var(--color-muted-foreground)]">
        {t("header.unsavedUpdate")}
      </span>
    );
  }
  return <AutosaveBadge autosave={autosave} />;
}

// Mutating actions hide on read-only; green stays the sole forward primary.
function HeaderActionToolbar({
  viewModel,
  writeActions,
  completionActions,
  isForeignSlidesDeck,
  isSubmitted,
}: Omit<LeadFormHeaderActionsProps, "isSlidesMode">) {
  const t = useTranslations("leadHeader");
  const {
    canRequestReopen,
    hasPendingReopen,
    currentUser,
    archivedHidden,
    fillFromLocked,
    isReadOnly,
    visiblePeriods,
  } = viewModel;
  const canEditDraft = !isReadOnly && !isForeignSlidesDeck;
  const canMutateSubmittedSection = isSubmitted && !isForeignSlidesDeck;

  return (
    <DocumentActionGroup>
      {canEditDraft && (
        <FillFromButton
          periods={visiblePeriods}
          archivedHidden={archivedHidden}
          disabled={writeActions.fillFromPending}
          lockedReason={fillFromLocked ? t("header.fillFromLocked") : undefined}
          onFillFrom={writeActions.handleFillFrom}
        />
      )}
      {canMutateSubmittedSection && (
        <SubmittedSectionAction
          authorRole={currentUser.authorRole}
          canRequestReopen={canRequestReopen}
          hasPendingReopen={hasPendingReopen}
          writeActions={writeActions}
        />
      )}
      {canEditDraft && (
        <LeadCompletionActions {...completionActions} label={t("header.completionActionsLabel")} />
      )}
    </DocumentActionGroup>
  );
}

export function LeadFormHeaderActions({
  isSlidesMode,
  ...header
}: LeadFormHeaderActionsProps): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <header
      data-layout-key="lead-report-header"
      data-layout-stability="position-size"
      className={LEAD_HEADER_ROW_CLASS}
    >
      <div className={LEAD_HEADER_TITLE_CLASS}>
        <LeadReportTitleBlock
          periodLabel={header.periodLabel}
          isReadOnly={header.viewModel.isReadOnly}
          viewModel={header.viewModel}
          isSubmitted={header.isSubmitted}
        />
        {!isSlidesMode && (
          <OfflineSaveNotice saving={header.completionActions.autosave.isInFlight} />
        )}
        {!isSlidesMode && (
          <HeaderStatusBadge
            isSubmitted={header.isSubmitted}
            isReadOnly={header.viewModel.isReadOnly}
            autosave={header.completionActions.autosave}
            pendingInput={header.pendingInput}
          />
        )}
      </div>
      <fieldset disabled={header.pendingInput} className="min-w-0 border-0 p-0">
        <legend className="sr-only">{t("header.actionsLegend")}</legend>
        <HeaderActionToolbar {...header} />
        {header.pendingInput ? (
          <p className="mt-1 text-compact text-[var(--color-muted-foreground)]">
            {t("header.pendingInputHint")}
          </p>
        ) : null}
      </fieldset>
    </header>
  );
}
