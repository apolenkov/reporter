"use client";

import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, type ReactNode, useId } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { useIsOnline } from "../../../../../../shared/lib/query/use-is-online";
import { isModifiedNavigation } from "../../../../../../shared/ui/feedback/modified-navigation";
import { type LeadSubmitReadiness, pendingReviewLabel } from "../../../../../report-sections";
import { autosaveReadinessCopy } from "../autosave-state-copy";
import { focusCompletionIssue } from "../overview-completion-focus/overview-completion-focus";

interface LeadSubmitReadinessSummaryProps {
  readonly reminder?: ReactNode;
  readonly previewIssues?: LeadSubmitReadiness["blockingIssues"];
  readonly hasUnansweredPlans?: boolean;
  readonly pendingInput?: boolean;
  readonly readiness: LeadSubmitReadiness;
  readonly onSubmit: () => void;
  readonly showSubmitAction?: boolean | undefined;
  readonly showAutosaveStatus?: boolean | undefined;
}

function saveProgress(locale: AppLocale, online: boolean): string {
  const translate = createTranslatorFor(locale, "leadHeader");
  return online ? translate("readiness.saving") : translate("autosave.offlineStatus");
}

function readinessMessages(
  { readiness, showAutosaveStatus }: ReadinessTextProps,
  locale: AppLocale,
  online: boolean,
) {
  const translate = createTranslatorFor(locale, "leadHeader");
  const detail = showAutosaveStatus
    ? autosaveReadinessCopy(readiness.autosaveState, online, locale)
    : undefined;
  if (readiness.submitPending) return { status: translate("readiness.submitting"), detail };
  if (readiness.blockingIssues.length > 0) {
    const guidance = translate("readiness.guidance");
    const status = `${pendingReviewLabel(readiness.blockingIssues.length, locale)}. ${guidance}`;
    return { status, detail };
  }
  if (["pending", "saving"].includes(readiness.autosaveState)) {
    const status = detail ?? saveProgress(locale, online);
    return { status, detail: undefined };
  }
  return { status: translate("readiness.ready"), detail };
}

interface ReadinessTextProps {
  readonly readiness: LeadSubmitReadiness;
  readonly showAutosaveStatus: boolean;
}

function ReadinessStatus({ children }: { readonly children: string }) {
  const t = useTranslations("leadHeader");
  return (
    <p className="mt-2 grid text-sm font-semibold" role="status">
      <span className="col-start-1 row-start-1">{children}</span>
      {[t("readiness.ready"), t("autosave.offlineStatus")].map((label) => (
        <span
          key={label}
          aria-hidden="true"
          data-reserve-label={label}
          className="invisible col-start-1 row-start-1 before:content-[attr(data-reserve-label)]"
        />
      ))}
    </p>
  );
}

function ReadinessText(props: ReadinessTextProps) {
  const t = useTranslations("leadHeader");
  const locale = useAppLocale();
  // The same onlineManager signal useSaveStatus uses, so the paragraph cannot
  // claim a save is in flight while the status line reports it paused.
  const online = useIsOnline();
  const { status, detail } = readinessMessages(props, locale, online);
  return (
    <div>
      <h2
        id="lead-submit-readiness-title"
        className="text-lg font-semibold text-[var(--color-foreground)]"
      >
        {t("readiness.title")}
      </h2>
      <ReadinessStatus>{status}</ReadinessStatus>
      {detail ? (
        <p className="mt-2 text-sm text-[var(--color-muted-foreground)]">{detail}</p>
      ) : null}
    </div>
  );
}

function DisabledReason({ id, reason }: { readonly id: string; readonly reason: string }) {
  return (
    <p
      id={id}
      data-testid="lead-summary-disabled-reason"
      className="mt-2 break-words text-sm text-[var(--color-muted-foreground)]"
    >
      {reason}
    </p>
  );
}

interface ReadinessSubmitProps {
  readonly readiness: LeadSubmitReadiness;
  readonly onSubmit: () => void;
}

function ReadinessSubmit({ readiness, onSubmit }: ReadinessSubmitProps) {
  const t = useTranslations("leadHeader");
  const reasonId = useId();
  const reason = readiness.submitPending
    ? t("readiness.submitting")
    : readiness.blockingIssues[0]?.label;
  const blockedReason = readiness.canOpenConfirmation ? undefined : reason;
  return (
    <div className="min-w-0 max-w-full sm:max-w-sm">
      <Button
        type="button"
        size="default"
        aria-label={t("readiness.submitReport")}
        onClick={onSubmit}
        disabled={!readiness.canOpenConfirmation}
        aria-describedby={blockedReason ? reasonId : undefined}
      >
        {t("readiness.submit")}
      </Button>
      {blockedReason ? <DisabledReason id={reasonId} reason={blockedReason} /> : null}
    </div>
  );
}

function ReadinessHeader({
  readiness,
  onSubmit,
  showSubmitAction,
  showAutosaveStatus = true,
}: LeadSubmitReadinessSummaryProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <ReadinessText readiness={readiness} showAutosaveStatus={showAutosaveStatus} />
      {showSubmitAction ? <ReadinessSubmit readiness={readiness} onSubmit={onSubmit} /> : null}
    </div>
  );
}

function BlockingIssue({
  item,
  pendingInput,
}: {
  readonly item: LeadSubmitReadiness["blockingIssues"][number];
  readonly pendingInput: boolean;
}) {
  const focus =
    pendingInput && item.id.startsWith("submit-validation:") ? undefined : item.overviewFocus;
  return (
    <li tabIndex={-1}>
      {focus ? (
        <a
          href={`#${focus}`}
          onClick={(event) => {
            if (isModifiedNavigation(event)) return;
            if (focus.startsWith("finish-")) event.preventDefault();
            focusCompletionIssue(focus);
          }}
          className="block min-h-11 content-center rounded-[var(--radius-sm)] font-semibold text-[var(--color-primary)] underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
        >
          {item.label}
        </a>
      ) : (
        item.label
      )}
    </li>
  );
}

interface BlockingIssuesProps {
  readonly compact: boolean;
  readonly items: LeadSubmitReadiness["blockingIssues"];
  readonly pendingInput: boolean;
}

const WARNING_PANEL =
  "mt-2 rounded-[var(--radius)] border border-[var(--color-destructive)]/35 bg-[var(--color-destructive-surface-subtle)] p-3";

function BlockingIssues({ items, pendingInput, compact }: BlockingIssuesProps) {
  const t = useTranslations("leadHeader");
  // On the preview every row may already carry its correction inside the open card,
  // so the filtered list is empty and only the open-edit warning is left to show.
  if (items.length === 0 && !(compact && pendingInput)) return null;
  return (
    <div className={compact ? "space-y-2" : WARNING_PANEL}>
      {!compact && (
        <h3 className="text-sm font-semibold text-[var(--color-destructive)]">
          {t("readiness.fixBefore")}
        </h3>
      )}
      {pendingInput && <p>{t("readiness.saveOrCancelOpen")}</p>}
      {items.length > 0 && (
        <ul
          data-blocking-issues=""
          className={`list-disc space-y-2 pl-5 text-sm text-[var(--color-foreground)] ${compact ? "" : "mt-4"}`}
        >
          {items.map((item) => (
            <BlockingIssue key={item.id} item={item} pendingInput={pendingInput} />
          ))}
        </ul>
      )}
    </div>
  );
}

const READINESS_PANEL =
  "rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-4 shadow-sm";

export function LeadSubmitReadinessSummary(props: LeadSubmitReadinessSummaryProps): JSX.Element {
  const { reminder, hasUnansweredPlans, pendingInput = false, readiness, previewIssues } = props;
  const previewBlocked = previewIssues !== undefined && readiness.blockingIssues.length > 0;
  const t = useTranslations("leadHeader");
  return (
    <section
      aria-labelledby={previewBlocked ? undefined : "lead-submit-readiness-title"}
      // The compact panel shows no heading, so name it with the same copy the
      // full panel's list heading uses, without repeating that copy on screen.
      aria-label={previewBlocked ? t("readiness.fixBefore") : undefined}
      className={previewBlocked ? "space-y-2 empty:hidden" : READINESS_PANEL}
      data-testid="lead-submit-readiness"
    >
      {!previewBlocked && <ReadinessHeader {...props} />}
      {reminder}
      {hasUnansweredPlans && (
        <p className="text-sm text-muted-foreground">{t("readiness.unansweredPlans")}</p>
      )}
      <BlockingIssues
        items={previewIssues ?? readiness.blockingIssues}
        pendingInput={pendingInput}
        compact={previewBlocked}
      />
    </section>
  );
}
