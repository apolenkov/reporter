"use client";

import { formatOrganizationClock, MS_PER_DAY, MS_PER_MINUTE } from "@weeklyreport/shared";
import { type JSX, type ReactNode, useEffect, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../../i18n/provider";
import type { LeadFormLoadedViewModel } from "../../../../report-sections";
import { formatLeadDeadlineCopy } from "../chrome/lead-report-header/lead-report-deadline";
import {
  deriveLeadReportLifecycle,
  LeadReportStatusLine,
} from "../chrome/lead-report-header/lead-report-status-line";
import { plainSpaces } from "./lead-week-dates";

export interface LeadWeekStateLineProps {
  readonly viewModel: LeadFormLoadedViewModel;
  readonly isSubmitted: boolean;
  readonly saveStatus: string | undefined;
  /** An open entry holds Submit, so the line says how to release it. */
  readonly pendingInput: boolean;
  readonly undo: ReactNode;
  readonly retry: ReactNode;
}

const CLOSING_PUNCTUATION = /[.…!?]$/u;

export function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, MS_PER_MINUTE);
    return () => {
      clearInterval(timer);
    };
  }, []);
  return now;
}

// Weekday and time are read on the organization's clock, like the full copy.
function DueText({
  deadline,
  timeZone,
}: {
  readonly deadline: Date;
  readonly timeZone: string;
}): JSX.Element {
  const t = useTranslations("leadHeader");
  const locale = useAppLocale();
  const now = useMinuteClock();
  const full = plainSpaces(formatLeadDeadlineCopy({ deadline, timeZone, locale, now }));
  // Under a day left, or past: the full copy is the warning itself.
  if (deadline.getTime() - now.getTime() < MS_PER_DAY) {
    return <span data-testid="lead-report-deadline">{full}</span>;
  }
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone })
    .format(deadline)
    .toLowerCase();
  const time = formatOrganizationClock(deadline, timeZone, locale);
  return (
    <span data-testid="lead-report-deadline" title={full}>
      <span aria-hidden="true">{t("week.dueShort", { weekday, time: plainSpaces(time) })}</span>
      <span className="sr-only">{full}</span>
    </span>
  );
}

function SaveState({
  status,
  followed,
}: {
  readonly status: string | undefined;
  readonly followed: boolean; // the due day or the hint is a second sentence
}): JSX.Element {
  const needsStop = followed && !!status && !CLOSING_PUNCTUATION.test(status);
  return (
    <span className="min-w-0">
      <span role="status" data-testid="overview-save-state">
        {status}
      </span>
      {needsStop ? <span aria-hidden="true">.</span> : null}
    </span>
  );
}

function draftLineState(
  viewModel: LeadFormLoadedViewModel,
  isSubmitted: boolean,
  pendingInput: boolean,
) {
  const isDraft = deriveLeadReportLifecycle(viewModel, isSubmitted).kind === "draft";
  const { reopened, isReadOnly, hasPendingReopen, reportDeadline } = viewModel;
  // In a plain draft the save status already says where the report stands.
  const plainDraft = isDraft && !reopened && !isReadOnly && !hasPendingReopen;
  return { plainDraft, deadline: isDraft && !pendingInput ? reportDeadline : null };
}

function lineSize(isSubmitted: boolean, undo: ReactNode) {
  if (isSubmitted) return "";
  return undo
    ? "min-h-12 md:h-12 md:overflow-y-auto wrap-anywhere"
    : "h-12 overflow-y-auto wrap-anywhere";
}

export function LeadWeekStateLine(props: LeadWeekStateLineProps): JSX.Element {
  const { viewModel, isSubmitted, saveStatus, pendingInput, undo, retry } = props;
  const t = useTranslations("leadHeader");
  const { plainDraft, deadline } = draftLineState(viewModel, isSubmitted, pendingInput);
  return (
    <div
      className={`flex min-w-0 flex-wrap items-center gap-2 text-sm text-[var(--color-muted-foreground)] ${lineSize(isSubmitted, undo)}`}
    >
      <div className={plainDraft && saveStatus ? "sr-only" : "min-w-0"}>
        <LeadReportStatusLine viewModel={viewModel} isSubmitted={isSubmitted} />
      </div>
      {!isSubmitted && (
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 max-md:max-h-12 max-md:overflow-y-auto md:contents">
          <SaveState status={saveStatus} followed={pendingInput || deadline !== null} />
          {pendingInput ? <span className="min-w-0">{t("header.pendingInputHint")}</span> : null}
          {deadline ? (
            <DueText deadline={deadline} timeZone={viewModel.organizationTimeZone} />
          ) : null}
        </div>
      )}
      {undo}
      {retry}
    </div>
  );
}
