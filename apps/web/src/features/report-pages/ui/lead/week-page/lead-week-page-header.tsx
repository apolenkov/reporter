"use client";

import Link from "next/link";
import { type JSX, type ReactNode, useId } from "react";

import { useAppLocale, useTranslations } from "../../../../../i18n/provider";
import { useSession } from "../../../../../shared/lib/auth/session-provider";
import { LEAD_REPORT_ROUTE } from "../../../../../shared/ui/navigation/nav-links/nav-links";
import { ArchiveToggle } from "../../../../../shared/ui/report-shell/archive-toggle";
import { MENU_LINE_CLASS } from "../../../../../shared/ui/report-shell/menu-line";
import { FillFromButton, PeriodNavigator } from "../../../../period";
import { LeadReportAssistantLazy } from "../chrome/lazy/lead-report-assistant-lazy";
import { canShowLeadReportAssistant } from "../chrome/lead-form-dialogs/lead-form-toolbar-controls";
import { formatLeadDeadlineCopy } from "../chrome/lead-report-header/lead-report-deadline";
import { deriveLeadReportLifecycle } from "../chrome/lead-report-header/lead-report-status-line";
import { RecordVisibilityToggle } from "../chrome/visibility/record-visibility-toggle";
import type { LeadFormEditorHandle } from "../shell/use-lead-form-data/use-lead-form-editor";
import { LeadWeekActions } from "./lead-week-actions";
import { formatLeadWeekRange } from "./lead-week-dates";
import { LeadWeekHeader } from "./lead-week-header";
import { LeadWeekMoreMenu } from "./lead-week-more-menu";
import { LeadWeekStateLine, useMinuteClock } from "./lead-week-state-line";

type ReadyView = Extract<LeadFormEditorHandle, { status: "ready" }>["view"];

export interface LeadWeekPageHeaderProps {
  readonly view: ReadyView;
  readonly pendingInput: boolean;
  readonly saveStatus: string | undefined;
  // Shown when the addressed week is not in the loaded list.
  readonly fallbackPeriodLabel: string | undefined;
  readonly showPasteHint: boolean;
  readonly undo: ReactNode;
  readonly retry: ReactNode;
  readonly primary: ReactNode;
}

function reportHref(targetReportId: string | null): string {
  return targetReportId
    ? `${LEAD_REPORT_ROUTE}/${encodeURIComponent(targetReportId)}`
    : LEAD_REPORT_ROUTE;
}

function useWeekTitle(view: ReadyView, fallback: string | undefined) {
  const t = useTranslations("leadHeader");
  const locale = useAppLocale();
  const now = useMinuteClock();
  const { visiblePeriods } = view.viewModel;
  const reportId = view.data.byPeriodData?.section.reportId;
  const period =
    reportId == null ? visiblePeriods[0] : visiblePeriods.find((entry) => entry.id === reportId);
  const range = period ? formatLeadWeekRange(period.periodStart, locale, now) : "";
  return {
    title: range ? t("week.title", { range }) : (fallback ?? t("header.myReport")),
    hint: period?.weekLabel,
  };
}

// The full deadline with its zone; the state line carries only the short form.
function FullDeadline({ view }: { readonly view: ReadyView }): JSX.Element | null {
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

function FillFromEntry({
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

function WeekPicker({
  view,
  fallbackPeriodLabel,
}: {
  readonly view: ReadyView;
  readonly fallbackPeriodLabel: string | undefined;
}): JSX.Element {
  const t = useTranslations("leadHeader");
  const labelId = useId();
  const { viewModel, data } = view;
  return (
    <div role="group" aria-labelledby={labelId} className="grid min-w-0 gap-1">
      <span id={labelId} className="text-sm">
        {t("week.chooseWeek")}
      </span>
      <PeriodNavigator
        parts="picker"
        periods={viewModel.visiblePeriods}
        fallbackLabel={fallbackPeriodLabel}
        showLeadSubmissionMarkers
        leadSubmittedAt={data.byPeriodData?.section.submittedAt ?? null}
        trailingControls={
          viewModel.hasArchivedPeriods ? (
            <ArchiveToggle
              checked={view.showArchivePeriods}
              onChange={view.onShowArchivePeriodsChange}
            />
          ) : undefined
        }
      />
    </div>
  );
}

// Everything used rarely: one press away from the title.
function MoreItems({
  view,
  pendingInput,
  slidesHref,
  fallbackPeriodLabel,
  showPasteHint,
}: {
  readonly view: ReadyView;
  readonly pendingInput: boolean;
  readonly slidesHref: string;
  readonly fallbackPeriodLabel: string | undefined;
  readonly showPasteHint: boolean;
}): JSX.Element {
  const t = useTranslations("leadHeader");
  const tg = useTranslations("guided");
  const { user } = useSession();
  return (
    <>
      <Link href={slidesHref} scroll={false} className={`${MENU_LINE_CLASS} md:hidden`}>
        {t("toolbar.slides")}
      </Link>
      <FillFromEntry view={view} pendingInput={pendingInput} />
      <WeekPicker view={view} fallbackPeriodLabel={fallbackPeriodLabel} />
      <RecordVisibilityToggle
        value={view.data.toolbarVisibility}
        onChange={view.data.onRecordVisibilityChange}
        labels="always"
      />
      {canShowLeadReportAssistant(user?.role) ? <LeadReportAssistantLazy asMenuLine /> : null}
      {showPasteHint ? (
        <p className="max-w-xs text-compact text-[var(--color-muted-foreground)]">
          {tg("write.hint")}
        </p>
      ) : null}
      <FullDeadline view={view} />
    </>
  );
}

export function LeadWeekPageHeader({
  view,
  pendingInput,
  saveStatus,
  fallbackPeriodLabel,
  showPasteHint,
  undo,
  retry,
  primary,
}: LeadWeekPageHeaderProps): JSX.Element {
  const t = useTranslations("leadHeader");
  const { title, hint } = useWeekTitle(view, fallbackPeriodLabel);
  const slidesHref = `${reportHref(view.data.targetReportId)}?mode=slides`;
  // Only the plain "saved" state shortens; anything else must stay readable.
  const savedShort =
    saveStatus === t("autosave.overviewAllSaved") ? t("week.savedShort") : saveStatus;
  return (
    <LeadWeekHeader
      title={title}
      titleHint={hint}
      arrows={
        <PeriodNavigator parts="arrows" explainLatest periods={view.viewModel.visiblePeriods} />
      }
      stateLine={
        <LeadWeekStateLine
          viewModel={view.viewModel}
          isSubmitted={view.isSubmitted}
          saveStatus={saveStatus}
          pendingInput={pendingInput}
          undo={undo}
          retry={retry}
        />
      }
      actions={
        <LeadWeekActions
          saveStatusShort={view.isSubmitted ? undefined : savedShort}
          slidesHref={slidesHref}
          more={
            <LeadWeekMoreMenu>
              <MoreItems
                view={view}
                pendingInput={pendingInput}
                slidesHref={slidesHref}
                fallbackPeriodLabel={fallbackPeriodLabel}
                showPasteHint={showPasteHint}
              />
            </LeadWeekMoreMenu>
          }
          primary={primary}
        />
      }
    />
  );
}
