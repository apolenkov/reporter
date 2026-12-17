"use client";

import { type JSX, useId, useState } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import { createTranslatorFor } from "../../../../../../i18n/translate";
import { useIsOnline } from "../../../../../../shared/lib/query/use-is-online";
import { isModifiedNavigation } from "../../../../../../shared/ui/feedback/modified-navigation";
import { type LeadSubmitReadiness, pendingReviewLabel } from "../../../../../report-sections";
import { autosaveReadinessCopy } from "../autosave-state-copy";
import { focusCompletionIssue } from "../overview-completion-focus/overview-completion-focus";

interface LeadSubmitReadinessSummaryProps {
  readonly hasUnansweredPlans?: boolean;
  readonly pendingInput?: boolean;
  readonly readiness: LeadSubmitReadiness;
  readonly onSubmit: () => void;
  readonly showSubmitAction?: boolean | undefined;
  readonly showAutosaveStatus?: boolean | undefined;
}

type Promotion = LeadSubmitReadiness["willAutoPromote"][number];

const PROMOTION_GROUPS = [{ kind: "product" }, { kind: "activity" }, { kind: "stage" }] as const;

function readinessStatusCopy(readiness: LeadSubmitReadiness, locale: AppLocale): string {
  const translate = createTranslatorFor(locale, "leadHeader");
  if (readiness.submitPending) return translate("readiness.submitting");
  if (readiness.blockingIssues.length > 0) {
    const guidance = translate("readiness.guidance");
    return readiness.pendingReviewCount > 0
      ? `${pendingReviewLabel(readiness.pendingReviewCount, locale)}. ${guidance}`
      : guidance;
  }
  return translate("readiness.ready");
}

function ReadinessHeader({
  readiness,
  onSubmit,
  showSubmitAction,
  showAutosaveStatus = true,
}: LeadSubmitReadinessSummaryProps) {
  const t = useTranslations("leadHeader");
  const locale = useAppLocale();
  // The same onlineManager signal useSaveStatus uses, so the paragraph cannot
  // claim a save is in flight while the status line reports it paused.
  const online = useIsOnline();
  const reasonId = useId();
  const reason = readiness.submitPending
    ? t("readiness.submitting")
    : readiness.blockingIssues[0]?.label;
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h2
          id="lead-submit-readiness-title"
          className="font-[family-name:var(--font-sans)] text-lg font-semibold text-[var(--color-foreground)]"
        >
          {t("readiness.title")}
        </h2>
        <p className="mt-1 text-sm font-semibold" role="status">
          {readinessStatusCopy(readiness, locale)}
        </p>
        {showAutosaveStatus ? (
          <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            {autosaveReadinessCopy(readiness.autosaveState, online, locale)}
          </p>
        ) : null}
      </div>
      {showSubmitAction ? (
        <div className="min-w-0 max-w-full sm:max-w-sm">
          <button
            type="button"
            aria-label={t("readiness.submitReport")}
            className="btn-press inline-flex min-h-10 max-md:min-h-[var(--touch-target-min)] max-md:min-w-[var(--touch-target-min)] items-center justify-center rounded-[var(--radius-pill)] border border-[var(--color-brand-accent)] bg-[var(--color-brand-accent)] px-5 py-2 font-[family-name:var(--font-sans)] text-sm font-semibold text-[var(--color-primary-foreground)] transition-colors hover:bg-[var(--color-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-primary)] focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={onSubmit}
            disabled={!readiness.canOpenConfirmation}
            aria-describedby={!readiness.canOpenConfirmation && reason ? reasonId : undefined}
          >
            {t("readiness.submit")}
          </button>
          {!readiness.canOpenConfirmation && reason ? (
            <p
              id={reasonId}
              data-testid="lead-summary-disabled-reason"
              className="mt-2 break-words text-sm text-[var(--color-muted-foreground)]"
            >
              {reason}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function PromotionGroup({
  title,
  items,
}: {
  readonly title: string;
  readonly items: readonly Promotion[];
}) {
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
        {title} ({items.length})
      </h3>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-[var(--color-foreground)]">
        {items.map((item) => (
          <li key={item.id}>{item.label}</li>
        ))}
      </ul>
    </div>
  );
}

function AutomaticStatusChanges({
  items,
}: {
  readonly items: LeadSubmitReadiness["willAutoPromote"];
}) {
  const t = useTranslations("leadHeader");
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  const groupTitle = {
    product: t("readiness.products"),
    activity: t("readiness.activities"),
    stage: t("readiness.stages"),
  } as const;
  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="mt-2 rounded-[var(--radius)] border border-[var(--color-border-subtle)] bg-[var(--color-surface-hover)]/40"
      data-testid="lead-submit-automatic-statuses"
    >
      <summary className="min-h-[var(--touch-target-min)] cursor-pointer px-4 py-2 text-sm marker:text-[var(--color-muted-foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--color-ring)]">
        <span className="font-semibold text-[var(--color-foreground)]">
          {t("readiness.whenSubmit")}
        </span>{" "}
        <span className="text-[var(--color-muted-foreground)]">
          {t("readiness.autoPromote", { count: items.length })}
        </span>
      </summary>
      <div className="grid max-h-64 gap-4 overflow-y-auto border-t border-[var(--color-border-subtle)] px-4 py-3 md:grid-cols-3">
        {PROMOTION_GROUPS.map((group) => (
          <PromotionGroup
            key={group.kind}
            title={groupTitle[group.kind]}
            items={items.filter((item) => item.kind === group.kind)}
          />
        ))}
      </div>
    </details>
  );
}

function BlockingIssues({
  items,
  pendingInput,
}: {
  readonly items: LeadSubmitReadiness["blockingIssues"];
  readonly pendingInput: boolean;
}) {
  const t = useTranslations("leadHeader");
  if (items.length === 0) return null;
  return (
    <div className="mt-2 rounded-[var(--radius)] border border-[var(--color-destructive)]/35 bg-[var(--color-destructive-surface-subtle)] p-3">
      <h3 className="text-sm font-semibold text-[var(--color-destructive)]">
        {t("readiness.fixBefore")}
      </h3>
      {pendingInput && <p>{t("readiness.saveOrCancelOpen")}</p>}
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-[var(--color-foreground)]">
        {items.map((item) => {
          const focus =
            pendingInput && item.id.startsWith("submit-validation:")
              ? undefined
              : item.overviewFocus;
          return (
            <li key={item.id}>
              {focus ? (
                <a
                  href={`#${focus}`}
                  onClick={(event) => {
                    if (isModifiedNavigation(event)) return;
                    // The editor owns focus after a completion link opens its dialog.
                    if (document.getElementById(focus)?.dataset.completionField)
                      event.preventDefault();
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
        })}
      </ul>
    </div>
  );
}

export function LeadSubmitReadinessSummary({
  hasUnansweredPlans,
  pendingInput = false,
  readiness,
  onSubmit,
  showSubmitAction,
  showAutosaveStatus = true,
}: LeadSubmitReadinessSummaryProps): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <section
      aria-labelledby="lead-submit-readiness-title"
      className="rounded-[var(--radius)] border border-[var(--color-border)] bg-[var(--color-card)] p-3 shadow-sm"
      data-testid="lead-submit-readiness"
    >
      <ReadinessHeader
        readiness={readiness}
        onSubmit={onSubmit}
        showSubmitAction={showSubmitAction}
        showAutosaveStatus={showAutosaveStatus}
      />
      {hasUnansweredPlans && (
        <p className="text-sm text-muted-foreground">{t("readiness.unansweredPlans")}</p>
      )}
      <AutomaticStatusChanges items={readiness.willAutoPromote} />
      <BlockingIssues items={readiness.blockingIssues} pendingInput={pendingInput} />
    </section>
  );
}
