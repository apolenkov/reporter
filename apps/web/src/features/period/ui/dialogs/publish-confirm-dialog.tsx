"use client";

import type { PublicationReadiness, WeeklyReportReadModel } from "@weeklyreport/shared";
import { ErrorState } from "@weeklyreport/ui/components/ui/data/states";
import type { JSX, ReactNode } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { publishOmissionNote } from "../../../../shared/lib/format/record-omission-text";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";

// What a publication freezes. A missing `readiness` means the server did not
// report it, which the dialog says instead of showing zeros.
export interface PublicationFacts {
  readonly submitted: number;
  readonly total: number;
  readonly readiness?: PublicationReadiness | undefined;
  // Unfinished risks and decisions that publishing leaves out, already worded.
  readonly omittedRecordsNote?: string | undefined;
}

export function publicationFacts(
  report: Pick<
    WeeklyReportReadModel,
    "submissionCount" | "totalLeads" | "publicationReadiness" | "publicationOmissions"
  >,
  locale: AppLocale,
): PublicationFacts {
  return {
    submitted: report.submissionCount,
    total: report.totalLeads,
    readiness: report.publicationReadiness,
    omittedRecordsNote: publishOmissionNote(report.publicationOmissions, locale),
  };
}

type PublicationFactsState =
  | { readonly status: "loading" }
  | { readonly status: "error"; readonly onReload: () => void }
  | { readonly status: "ready"; readonly facts: PublicationFacts };

interface PublishConfirmDialogProps {
  readonly open: boolean;
  readonly periodLabel?: string | undefined;
  readonly state: PublicationFactsState;
  readonly isPending: boolean;
  readonly failure?: string | undefined;
  // False once nothing is left to publish: a refusal stays readable, not repeatable.
  readonly canConfirm?: boolean;
  readonly testId?: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

function isComplete({ submitted, total, readiness }: PublicationFacts): boolean {
  return (
    submitted >= total &&
    readiness !== undefined &&
    readiness.approved >= submitted &&
    readiness.reopenRequests === 0
  );
}

function ReadinessRow({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-1">
      <dt>{label}</dt>
      <dd className="shrink-0 font-semibold text-[var(--color-foreground)]">{children}</dd>
    </div>
  );
}

function ValueSkeleton() {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-4 w-14 animate-pulse rounded bg-[var(--color-border)] align-middle motion-reduce:animate-none"
    />
  );
}

function ReadinessRows({ facts }: { readonly facts: PublicationFacts | null }) {
  const t = useTranslations("periodActions");
  const tCommon = useTranslations("common");
  const readiness = facts?.readiness;
  const unavailable = facts ? tCommon("notAvailable") : <ValueSkeleton />;
  return (
    <dl className="mt-1">
      <ReadinessRow label={t("publishLock.readinessSubmitted")}>
        {facts ? (
          t("publishLock.readinessOf", { count: facts.submitted, total: facts.total })
        ) : (
          <ValueSkeleton />
        )}
      </ReadinessRow>
      <ReadinessRow label={t("publishLock.readinessApproved")}>
        {facts && readiness
          ? t("publishLock.readinessOf", { count: readiness.approved, total: facts.submitted })
          : unavailable}
      </ReadinessRow>
      <ReadinessRow label={t("publishLock.readinessRequests")}>
        {readiness ? readiness.reopenRequests : unavailable}
      </ReadinessRow>
    </dl>
  );
}

function submissionNotes(
  { submitted, total }: PublicationFacts,
  t: AppTranslator<"periodActions">,
): string[] {
  if (submitted === 0) return [t("publishLock.requirementHint")];
  return submitted > 0 && submitted < total ? [t("publishLock.publishPendingSubtitle")] : [];
}

function reviewNote(facts: PublicationFacts, t: AppTranslator<"periodActions">): string | null {
  if (facts.submitted === 0) return null;
  if (!facts.readiness) return t("publishLock.reviewUnavailableNote");
  const unapproved = facts.submitted - facts.readiness.approved;
  return unapproved > 0 ? t("publishLock.reviewIncompleteNote", { count: unapproved }) : null;
}

function ReviewNotice({ facts }: { readonly facts: PublicationFacts }) {
  const t = useTranslations("periodActions");
  const note = reviewNote(facts, t);
  if (!note) return null;
  return (
    <p className="mt-3 rounded-[var(--radius-sm)] border border-[var(--color-status-at-risk-border)] bg-[var(--color-status-at-risk-bg)] p-3 text-[var(--color-status-at-risk-fg)]">
      {note}
    </p>
  );
}

function ReadinessNotes({ facts }: { readonly facts: PublicationFacts }) {
  const t = useTranslations("periodActions");
  const notes = [
    ...submissionNotes(facts, t),
    ...(facts.readiness && facts.readiness.reopenRequests > 0
      ? [t("publishLock.readinessRequestsNote")]
      : []),
    ...(facts.omittedRecordsNote === undefined ? [] : [facts.omittedRecordsNote]),
  ];
  return (
    <>
      <ReviewNotice facts={facts} />
      {notes.map((note) => (
        <p key={note} className="mt-2">
          {note}
        </p>
      ))}
    </>
  );
}

function ReadinessError({ onReload }: { readonly onReload: () => void }) {
  const t = useTranslations("periodActions");
  return (
    <ErrorState
      className="mt-2"
      title={t("publishLock.readinessError")}
      retryLabel={t("publishLock.readinessReload")}
      onRetry={onReload}
    />
  );
}

function PublicationReadinessSection({ state }: { readonly state: PublicationFactsState }) {
  const t = useTranslations("periodActions");
  return (
    <div className="mt-4 border-t border-[var(--color-border)] pt-3">
      <p className="font-semibold text-[var(--color-foreground)]">
        {t("publishLock.readinessTitle")}
      </p>
      {state.status === "error" ? (
        <ReadinessError onReload={state.onReload} />
      ) : (
        <ReadinessRows facts={state.status === "ready" ? state.facts : null} />
      )}
      {state.status === "loading" ? (
        <p role="status" className="sr-only">
          {t("publishLock.readinessLoading")}
        </p>
      ) : null}
      {state.status === "ready" ? <ReadinessNotes facts={state.facts} /> : null}
    </div>
  );
}

function PublishDescription({
  periodLabel,
  state,
}: Pick<PublishConfirmDialogProps, "periodLabel" | "state">) {
  const t = useTranslations("periodActions");
  return (
    <>
      {periodLabel ? (
        <p className="mb-1 break-words font-semibold text-[var(--color-foreground)]">
          {periodLabel}
        </p>
      ) : null}
      <p>{t("publishLock.publishConsequence")}</p>
      <PublicationReadinessSection state={state} />
    </>
  );
}

// The one confirmation every publish entry point opens
// (openspec: period-lifecycle-ui, "The publish confirmation states publication
// readiness"). Reopening can be refused, so it makes no reversibility claim.
export function PublishConfirmDialog(props: PublishConfirmDialogProps): JSX.Element {
  const t = useTranslations("periodActions");
  const { state, canConfirm = true, testId } = props;
  const facts = state.status === "ready" ? state.facts : null;
  return (
    <ConfirmationDialog
      open={props.open}
      title={t("publishLock.publishTitle")}
      description={<PublishDescription periodLabel={props.periodLabel} state={state} />}
      confirmLabel={
        facts && isComplete(facts)
          ? t("publishLock.publishAndLock")
          : t("publishLock.publishAnyway")
      }
      pendingLabel={t("confirm.publishPending")}
      isPending={props.isPending}
      failure={props.failure}
      confirmDisabled={!canConfirm || facts === null || facts.submitted === 0}
      {...(testId === undefined ? {} : { testId })}
      onClose={props.onCancel}
      onConfirm={props.onConfirm}
    />
  );
}
