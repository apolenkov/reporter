"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { LeadReportStatusLine } from "../../chrome/lead-report-header/lead-report-status-line";
import { PinnedWeekActions } from "../header/lead-week-actions";
import type { LeadWeekPageHeaderProps } from "../header/lead-week-page-header";
import { draftLineState, DueText, usePhoneStatus } from "../lead-week-state-line";

/** A week without an action of its own only says where it stands. */
export function PhoneWeekStatus({ view }: Pick<LeadWeekPageHeaderProps, "view">): JSX.Element {
  return (
    <div className="mb-3 min-w-0">
      <LeadReportStatusLine viewModel={view.viewModel} isSubmitted={view.isSubmitted} />
    </div>
  );
}

interface SettledStateProps {
  readonly label: string;
  readonly deadline: Date | null;
  readonly timeZone: string;
}

// An unsaved change takes the line; the deadline comes back with the short state.
function SettledState({ label, deadline, timeZone }: SettledStateProps) {
  return (
    <>
      <span aria-hidden="true">{label}</span>
      {deadline ? (
        <>
          <span aria-hidden="true">·</span>
          <DueText deadline={deadline} timeZone={timeZone} />
        </>
      ) : null}
    </>
  );
}

function DraftState({ view, saveStatus, pendingInput }: LeadWeekPageHeaderProps) {
  const { viewModel, isSubmitted } = view;
  const { plainDraft, deadline } = draftLineState(viewModel, isSubmitted, pendingInput);
  const { label, failure } = usePhoneStatus({ saveStatus, pendingInput });
  const statusClass = failure ? "text-[var(--color-destructive)]" : "";
  return (
    <>
      {plainDraft && saveStatus ? null : (
        <LeadReportStatusLine viewModel={viewModel} isSubmitted={isSubmitted} />
      )}
      <span
        role="status"
        data-testid="overview-save-state"
        className={label ? "sr-only" : statusClass}
      >
        {saveStatus}
      </span>
      {label ? (
        <SettledState {...{ label, deadline }} timeZone={viewModel.organizationTimeZone} />
      ) : null}
    </>
  );
}

// Undo shares the compact line. A wrapped Retry needs its full height below the error.
const STATE_LINE_CLASS =
  "flex min-h-6 min-w-0 flex-wrap items-center justify-center gap-x-1.5 text-center text-compact text-muted-foreground [&>button:not([data-overview-retry])]:-my-2.5 [&>button]:min-h-11 [&>button]:border-0 [&>button]:bg-transparent [&>button]:px-2 [&>button]:text-brand-accent";

/** What is saved, the deadline and the one button of the page. */
export function PhoneWeekBar(props: LeadWeekPageHeaderProps): JSX.Element {
  const { view, undo, retry, primary } = props;
  const tc = useTranslations("common");
  return (
    <PinnedWeekActions>
      <div
        role="group"
        data-testid="lead-week-actions"
        data-print-hide="true"
        aria-label={tc("toolbar.documentActions")}
        data-phone-week-bar=""
        className="lead-week-actions grid min-w-0 gap-2"
      >
        <div className={STATE_LINE_CLASS}>
          {view.isSubmitted ? (
            <LeadReportStatusLine viewModel={view.viewModel} isSubmitted />
          ) : (
            <DraftState {...props} />
          )}
          {undo}
          {retry}
        </div>
        {primary ? (
          <div className="min-w-0 [&_button]:w-full [&_button]:rounded-md">{primary}</div>
        ) : null}
      </div>
    </PinnedWeekActions>
  );
}
