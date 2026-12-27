"use client";

import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import { type JSX, type ReactNode } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatWeekRange } from "../../../../shared/lib/format/week-range";
import { StaleDataNotice } from "../../../../shared/ui/feedback/stale-data/stale-data-notice";
import { WholeWords } from "../../../../shared/ui/layout/whole-words";
import { DocumentActionGroup } from "../../../../shared/ui/report-shell/report-breadcrumb/report-toolbar";
import { PeriodNavigator } from "../../../period";
import type { ReportPageControls } from "./report-page-controls";
import { ReportPageMenu, SlidesLink } from "./report-page-menu";
import { ReportPageStatus, type ReportPageStatusProps } from "./report-page-status";

interface ReportPageHeaderProps {
  readonly periodStart: Date | undefined;
  readonly periodLabel: string;
  readonly controls: ReportPageControls | undefined;
  /** Absent until the report is known. */
  readonly status: ReportPageStatusProps | "loading" | undefined;
  readonly hint: string | undefined;
  /** Publish, export and archive: what the reader may do with the report. */
  readonly actions: ReactNode;
}

/** Two compact week arrows: the loaded control is a pair of 44 px touch targets. */
export function ReportPageArrowsSkeleton({ testId }: { readonly testId: string }): JSX.Element {
  return (
    <div data-testid={testId} className="flex shrink-0 items-center gap-2" aria-hidden="true">
      <Skeleton className="size-[var(--touch-target-min)] rounded-[var(--radius-pill)]" />
      <Skeleton className="size-[var(--touch-target-min)] rounded-[var(--radius-pill)]" />
    </div>
  );
}

/** Its own alert only when the history alone failed; grey under the page's notice. */
function HistoryMissing({ controls }: { readonly controls: ReportPageControls }) {
  const t = useTranslations("headReports");
  if (controls.historyQuiet === true || (controls.historyStale?.updatedAt ?? 0) > 0) {
    return (
      <span
        data-testid={`${controls.audience}-history-pending`}
        className="text-compact text-[var(--color-muted-foreground)]"
      >
        {t("viewer.notLoadedYet")}
      </span>
    );
  }
  return (
    <span
      role="alert"
      data-testid={`${controls.audience}-history-error`}
      className="text-compact font-medium text-status-at-risk-fg"
    >
      {t("viewer.historyUnavailable")}
    </span>
  );
}

function WeekNavigation({ controls }: { readonly controls: ReportPageControls }) {
  if (controls.historyError) return <HistoryMissing controls={controls} />;
  if (controls.historyLoading) {
    return <ReportPageArrowsSkeleton testId={`${controls.audience}-period-navigation-skeleton`} />;
  }
  return (
    <PeriodNavigator
      parts="arrows"
      periods={controls.periods}
      currentPeriodId={controls.currentPeriodId}
      urlBuilder={controls.urlBuilder}
    />
  );
}

function WeekArrows({ controls }: { readonly controls: ReportPageControls }) {
  return (
    <>
      <WeekNavigation controls={controls} />
      {controls.historyStale ? (
        <span className="ml-2">
          <StaleDataNotice
            compact
            updatedAt={controls.historyStale.updatedAt}
            missing={controls.historyError ? undefined : controls.historyStale.missing}
            retrying={controls.historyStale.retrying}
            onRetry={controls.historyStale.retry}
          />
        </span>
      ) : null}
    </>
  );
}

function HeaderStatus({
  status,
  audience,
}: Pick<ReportPageHeaderProps, "status"> & {
  readonly audience: ReportPageControls["audience"] | undefined;
}): JSX.Element | null {
  if (status === undefined) return null;
  const showSecondLine = audience !== "viewer";
  return (
    <div className="contents max-md:[&>*]:order-2">
      {status === "loading" ? (
        <div data-testid="report-page-status-skeleton" className="basis-full" aria-hidden="true">
          <Skeleton className="h-4 w-72 max-w-full" />
          {showSecondLine ? <Skeleton className="mt-0.5 h-4 w-56 max-w-full" /> : null}
        </div>
      ) : (
        <ReportPageStatus {...status} />
      )}
    </div>
  );
}

function WeekTitle({
  periodStart,
  periodLabel,
}: Pick<ReportPageHeaderProps, "periodStart" | "periodLabel">) {
  const t = useTranslations("headReports");
  const locale = useAppLocale();
  const range = periodStart ? formatWeekRange(periodStart, locale, new Date()) : "";
  return (
    <h1 className="app-page-heading">
      {range ? (
        <>
          {/* A phone has room for the dates only, with the menu beside them. */}
          <span className="max-md:hidden">
            <WholeWords text={t("page.weekWord")} />{" "}
          </span>
          <WholeWords text={range} />
        </>
      ) : (
        <WholeWords text={periodLabel} />
      )}
    </h1>
  );
}

function HeaderActions({ controls, actions }: Pick<ReportPageHeaderProps, "controls" | "actions">) {
  return (
    <div className="ml-auto flex flex-wrap items-center gap-2 max-md:contents">
      {controls ? (
        <>
          {controls.view === "slides" ? null : (
            <SlidesLink href={controls.slidesHref} className="max-md:hidden" />
          )}
          <span className="max-md:ml-auto">
            <ReportPageMenu controls={controls} />
          </span>
        </>
      ) : null}
      <div className="max-md:order-1 max-md:basis-full">
        <DocumentActionGroup>{actions}</DocumentActionGroup>
      </div>
    </div>
  );
}

function ReaderGroup({ controls }: Pick<ReportPageHeaderProps, "controls">) {
  if (controls?.audience !== "viewer" || !controls.groupName) return null;
  return (
    <p className="min-w-0 basis-full wrap-anywhere text-compact text-[var(--color-muted-foreground)] max-md:order-2 xl:hidden">
      {controls.groupName}
    </p>
  );
}

/** The week as the title, its neighbours, and what can be done with the report. */
export function ReportPageHeader(props: ReportPageHeaderProps): JSX.Element {
  const { controls } = props;
  return (
    <header
      data-layout-key="weekly-report-header"
      data-layout-stability="position-size"
      className="flex flex-wrap items-center gap-x-3 gap-y-2"
    >
      <WeekTitle periodStart={props.periodStart} periodLabel={props.periodLabel} />
      {controls ? (
        <div className="flex items-center" data-print-hide="true">
          <WeekArrows controls={controls} />
        </div>
      ) : null}
      <HeaderActions controls={controls} actions={props.actions} />
      <ReaderGroup controls={controls} />
      <HeaderStatus status={props.status} audience={controls?.audience} />
      {props.hint === undefined ? null : (
        <p className="basis-full text-compact text-[var(--color-muted-foreground)] max-md:order-2">
          {props.hint}
        </p>
      )}
    </header>
  );
}
