"use client";

import Link from "next/link";
import { type JSX, type ReactNode, useId } from "react";

import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { useSession } from "../../../../../../shared/lib/auth/session-provider";
import { LEAD_REPORT_ROUTE } from "../../../../../../shared/ui/navigation/nav-links/nav-links";
import { ArchiveToggle } from "../../../../../../shared/ui/report-shell/archive-toggle";
import { MENU_LINE_CLASS } from "../../../../../../shared/ui/report-shell/menu-line";
import { FillFromButton, PeriodNavigator } from "../../../../../period";
import { LeadReportAssistantLazy } from "../../chrome/lazy/lead-report-assistant-lazy";
import { canShowLeadReportAssistant } from "../../chrome/lead-form-dialogs/lead-form-toolbar-controls";
import {
  formatLeadDeadlineCopy,
  useMinuteClock,
} from "../../chrome/lead-report-header/lead-report-deadline";
import { deriveLeadReportLifecycle } from "../../chrome/lead-report-header/lead-report-status-line";
import { RecordVisibilityToggle } from "../../chrome/visibility/record-visibility-toggle";
import type { LeadFormEditorHandle } from "../../shell/use-lead-form-data/use-lead-form-editor";
import { formatLeadWeekRange } from "../lead-week-dates";
import { LeadWeekStateLine } from "../lead-week-state-line";
import { LeadWeekActions } from "./lead-week-actions";
import { LeadWeekHeader } from "./lead-week-header";
import { LeadWeekMoreMenu } from "./lead-week-more-menu";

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
  // The slides page has its own line for slides and record visibility.
  readonly slidesMode?: boolean | undefined;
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
    range,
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

function archiveToggle(view: ReadyView): JSX.Element | undefined {
  if (!view.viewModel.hasArchivedPeriods) return undefined;
  return (
    <ArchiveToggle checked={view.showArchivePeriods} onChange={view.onShowArchivePeriodsChange} />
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
    <div role="group" aria-labelledby={labelId} className="grid min-w-0 gap-2">
      <span id={labelId} className="text-sm">
        {t("week.chooseWeek")}
      </span>
      <PeriodNavigator
        parts="picker"
        periods={viewModel.visiblePeriods}
        fallbackLabel={fallbackPeriodLabel}
        showLeadSubmissionMarkers
        leadSubmittedAt={data.byPeriodData?.section.submittedAt ?? null}
        trailingControls={archiveToggle(view)}
      />
    </div>
  );
}

function ViewPreferences({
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

function PasteHint(): JSX.Element {
  const tg = useTranslations("guided");
  return (
    <p className="max-w-xs text-compact text-[var(--color-muted-foreground)]">{tg("write.hint")}</p>
  );
}

// Everything used rarely: one press away from the title.
interface MoreItemsProps {
  readonly view: ReadyView;
  readonly pendingInput: boolean;
  readonly slidesHref: string;
  readonly fallbackPeriodLabel: string | undefined;
  readonly showPasteHint: boolean;
  readonly slidesMode: boolean;
}

function MoreItems({
  view,
  pendingInput,
  slidesHref,
  fallbackPeriodLabel,
  showPasteHint,
  slidesMode,
}: MoreItemsProps): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <>
      {slidesMode ? null : (
        <Link href={slidesHref} scroll={false} className={`${MENU_LINE_CLASS} md:hidden`}>
          {t("toolbar.slides")}
        </Link>
      )}
      <FillFromEntry view={view} pendingInput={pendingInput} />
      <WeekPicker view={view} fallbackPeriodLabel={fallbackPeriodLabel} />
      <ViewPreferences view={view} showVisibility={!slidesMode} />
      {showPasteHint ? <PasteHint /> : null}
      <FullDeadline view={view} />
    </>
  );
}

function HeaderStateLine({ header }: { readonly header: LeadWeekPageHeaderProps }): JSX.Element {
  const { view } = header;
  return (
    <LeadWeekStateLine
      viewModel={view.viewModel}
      isSubmitted={view.isSubmitted}
      saveStatus={header.saveStatus}
      pendingInput={header.pendingInput}
      undo={header.undo}
      retry={header.retry}
    />
  );
}

function HeaderActions({ header }: { readonly header: LeadWeekPageHeaderProps }): JSX.Element {
  const t = useTranslations("leadHeader");
  const { view, pendingInput, saveStatus } = header;
  const slidesMode = header.slidesMode === true;
  const slidesHref = `${reportHref(view.data.targetReportId)}?mode=slides`;
  // Only the plain "saved" state shortens; anything else must stay readable.
  const savedShort =
    saveStatus === t("autosave.overviewAllSaved") ? t("week.savedShort") : saveStatus;
  return (
    <LeadWeekActions
      saveStatusShort={view.isSubmitted ? undefined : savedShort}
      slidesHref={slidesMode ? undefined : slidesHref}
      more={
        <LeadWeekMoreMenu>
          <MoreItems
            view={view}
            pendingInput={pendingInput}
            slidesHref={slidesHref}
            fallbackPeriodLabel={header.fallbackPeriodLabel}
            showPasteHint={header.showPasteHint}
            slidesMode={slidesMode}
          />
        </LeadWeekMoreMenu>
      }
      primary={header.primary}
    />
  );
}

export function LeadWeekPageHeader(header: LeadWeekPageHeaderProps): JSX.Element {
  const { view, fallbackPeriodLabel } = header;
  const { title, hint, range } = useWeekTitle(view, fallbackPeriodLabel);
  return (
    <LeadWeekHeader
      range={range}
      title={title}
      titleHint={hint}
      arrows={
        <PeriodNavigator parts="arrows" explainLatest periods={view.viewModel.visiblePeriods} />
      }
      stateLine={<HeaderStateLine header={header} />}
      actions={<HeaderActions header={header} />}
    />
  );
}
