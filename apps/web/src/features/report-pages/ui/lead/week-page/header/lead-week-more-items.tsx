"use client";

import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { useSession } from "../../../../../../shared/lib/auth/session-provider";
import { LEAD_REPORT_ROUTE } from "../../../../../../shared/ui/navigation/nav-links/nav-links";
import { FillFromButton } from "../../../../../period";
import { LeadReportAssistantLazy } from "../../chrome/lazy/lead-report-assistant-lazy";
import { canShowLeadReportAssistant } from "../../chrome/lead-form-dialogs/lead-form-toolbar-controls";
import { formatLeadDeadlineCopy } from "../../chrome/lead-report-header/lead-report-deadline";
import { deriveLeadReportLifecycle } from "../../chrome/lead-report-header/lead-report-status-line";
import { RecordVisibilityToggle } from "../../chrome/visibility/record-visibility-toggle";
import type { LeadFormEditorHandle } from "../../shell/use-lead-form-data/use-lead-form-editor";
import { useMinuteClock } from "../lead-week-state-line";

export type ReadyView = Extract<LeadFormEditorHandle, { status: "ready" }>["view"];

function reportHref(targetReportId: string | null): string {
  return targetReportId
    ? `${LEAD_REPORT_ROUTE}/${encodeURIComponent(targetReportId)}`
    : LEAD_REPORT_ROUTE;
}

export function slidesHrefOf(view: ReadyView): string {
  return `${reportHref(view.data.targetReportId)}?mode=slides`;
}

// The full deadline with its zone; the state line carries only the short form.
export function FullDeadline({ view }: { readonly view: ReadyView }): JSX.Element | null {
  const locale = useAppLocale();
  const now = useMinuteClock();
  const { reportDeadline: deadline, organizationTimeZone: timeZone } = view.viewModel;
  const isDraft = deriveLeadReportLifecycle(view.viewModel, view.isSubmitted).kind === "draft";
  if (!isDraft || !deadline) return null;
  return (
    <p className="text-sm text-[var(--color-muted-foreground)]">
      {formatLeadDeadlineCopy({ deadline, timeZone, locale, now })}
    </p>
  );
}

export function FillFromEntry({
  view,
  pendingInput,
}: {
  readonly view: ReadyView;
  readonly pendingInput: boolean;
}): JSX.Element | null {
  const t = useTranslations("leadHeader");
  const { viewModel, writeActions, data } = view;
  if (viewModel.isReadOnly || data.isForeignSlidesDeck) return null;
  return (
    <fieldset disabled={pendingInput} className="min-w-0 border-0 p-0">
      <legend className="sr-only">{t("header.actionsLegend")}</legend>
      <FillFromButton
        asMenuLines
        periods={viewModel.visiblePeriods}
        archivedHidden={viewModel.archivedHidden}
        disabled={writeActions.fillFromPending}
        lockedReason={viewModel.fillFromLocked ? t("header.fillFromLocked") : undefined}
        onFillFrom={writeActions.handleFillFrom}
      />
    </fieldset>
  );
}

export function ViewPreferences({
  view,
  showVisibility,
}: {
  readonly view: ReadyView;
  readonly showVisibility: boolean;
}): JSX.Element {
  const { user } = useSession();
  return (
    <>
      {showVisibility ? (
        <RecordVisibilityToggle
          value={view.data.toolbarVisibility}
          onChange={view.data.onRecordVisibilityChange}
          labels="always"
        />
      ) : null}
      {canShowLeadReportAssistant(user?.role) ? <LeadReportAssistantLazy asMenuLine /> : null}
    </>
  );
}
