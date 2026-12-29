"use client";

import Link from "next/link";
import { type JSX, type ReactNode, useId } from "react";

import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { usePhone } from "../../../../../../shared/hooks/viewport/use-phone";
import { ArchiveToggle } from "../../../../../../shared/ui/report-shell/archive-toggle";
import { MENU_LINE_CLASS } from "../../../../../../shared/ui/report-shell/menu-line";
import { PeriodNavigator } from "../../../../../period";
import { formatLeadWeekRange } from "../lead-week-dates";
import { LeadWeekStateLine, useMinuteClock } from "../lead-week-state-line";
import { formatCompactWeekRange, PhoneWeekHeader } from "../phone/phone-week-header";
import { LeadWeekActions } from "./lead-week-actions";
import { LeadWeekHeader } from "./lead-week-header";
import {
  FillFromEntry,
  FullDeadline,
  type ReadyView,
  slidesHrefOf,
  ViewPreferences,
} from "./lead-week-more-items";
import { LeadWeekMoreMenu } from "./lead-week-more-menu";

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
    compact: period ? formatCompactWeekRange(period.periodStart, locale, now) : "",
    title: range ? t("week.title", { range }) : (fallback ?? t("header.myReport")),
    hint: period?.weekLabel,
  };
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
  const slidesHref = slidesHrefOf(view);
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
  const { title, hint, range, compact } = useWeekTitle(view, fallbackPeriodLabel);
  const phone = usePhone();
  if (phone && header.slidesMode !== true)
    return (
      <PhoneWeekHeader
        {...header}
        compactRange={compact}
        title={title}
        range={range}
        titleHint={hint}
      />
    );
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
