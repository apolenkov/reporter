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
export function DueText({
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
  const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone })
    .format(deadline)
    .toLowerCase();
  const time = plainSpaces(formatOrganizationClock(deadline, timeZone, locale));
  const warning = deadline.getTime() - now.getTime() < MS_PER_DAY;
  const day = new Intl.DateTimeFormat(locale, { weekday: "short", timeZone }).format(deadline);
  const compact = deadline <= now ? t("week.pastShort") : t("week.duePhone", { day, time });
  return (
    <span data-testid="lead-report-deadline" title={full}>
      <span className="md:hidden" aria-hidden="true">
        {compact}
      </span>
      <span className="hidden md:inline" aria-hidden="true">
        {warning ? full : t("week.dueShort", { weekday, time })}
      </span>
      <span className="sr-only">{full}</span>
    </span>
  );
}

function SaveState({
  status,
  followed,
  compact,
}: {
  readonly status: string | undefined;
  readonly compact: boolean;
  readonly followed: boolean; // the due day or the hint is a second sentence
}): JSX.Element {
  const needsStop = followed && !!status && !CLOSING_PUNCTUATION.test(status);
  return (
    <span className={compact ? "max-md:sr-only" : "min-w-0"}>
      <span role="status" data-testid="overview-save-state">
        {status}
      </span>
      {needsStop ? <span aria-hidden="true">.</span> : null}
    </span>
  );
}

export function draftLineState(
  viewModel: LeadFormLoadedViewModel,
  isSubmitted: boolean,
  pendingInput: boolean,
): { readonly plainDraft: boolean; readonly deadline: Date | null } {
  const isDraft = deriveLeadReportLifecycle(viewModel, isSubmitted).kind === "draft";
  const { reopened, isReadOnly, hasPendingReopen, reportDeadline } = viewModel;
  // In a plain draft the save status already says where the report stands.
  const plainDraft = isDraft && !reopened && !isReadOnly && !hasPendingReopen;
  return { plainDraft, deadline: isDraft && !pendingInput ? reportDeadline : null };
}

export type DraftLineProps = Pick<LeadWeekStateLineProps, "pendingInput" | "saveStatus"> & {
  readonly deadline: Date | null | undefined;
  readonly timeZone: string;
};

export function usePhoneStatus({
  saveStatus,
  pendingInput,
}: Pick<DraftLineProps, "saveStatus" | "pendingInput">): {
  readonly failure: boolean;
  readonly label: string | null;
} {
  const t = useTranslations("leadHeader");
  const failure =
    saveStatus === t("autosave.offlineStatus") || saveStatus === t("autosave.overviewSomeUnsaved");
  const saved = saveStatus === t("autosave.overviewAllSaved");
  const hint = pendingInput && !failure;
  const short = hint ? t("week.pendingShort") : t("week.savedShort");
  return { failure, label: hint || saved ? short : null };
}

function DraftLine(props: DraftLineProps) {
  const { saveStatus, pendingInput, deadline, timeZone } = props;
  const t = useTranslations("leadHeader");
  const { failure, label } = usePhoneStatus(props);
  // Three compact lines beside Undo. Failures can wrap the buttons below.
  const compact = failure ? "" : "max-md:basis-0 max-md:text-compact max-md:leading-4";
  const hintClass = failure ? "min-w-0" : "max-md:sr-only";
  const followed = pendingInput || !!deadline;
  return (
    <div
      className={`flex min-w-0 flex-1 basis-40 flex-wrap items-center gap-x-2 md:contents ${compact}`}
    >
      <SaveState status={saveStatus} followed={followed} compact={!!label} />
      {pendingInput ? <span className={hintClass}>{t("header.pendingInputHint")}</span> : null}
      {label ? (
        <span aria-hidden="true" data-testid="week-compact-status" className="md:hidden">
          {label}
        </span>
      ) : null}
      {deadline ? <DueText deadline={deadline} timeZone={timeZone} /> : null}
    </div>
  );
}

export function LeadWeekStateLine(props: LeadWeekStateLineProps): JSX.Element {
  const { viewModel, isSubmitted, saveStatus, pendingInput, undo, retry } = props;
  const { plainDraft, deadline } = draftLineState(viewModel, isSubmitted, pendingInput);
  return (
    <div
      className={`flex min-w-0 flex-wrap items-center gap-2 text-sm text-[var(--color-muted-foreground)] ${isSubmitted ? "" : "min-h-12 wrap-anywhere"}`}
    >
      <div className={plainDraft && saveStatus ? "sr-only" : "min-w-0"}>
        <LeadReportStatusLine viewModel={viewModel} isSubmitted={isSubmitted} />
      </div>
      {!isSubmitted && (
        <DraftLine
          saveStatus={saveStatus}
          pendingInput={pendingInput}
          deadline={deadline}
          timeZone={viewModel.organizationTimeZone}
        />
      )}
      {undo}
      {retry}
    </div>
  );
}
