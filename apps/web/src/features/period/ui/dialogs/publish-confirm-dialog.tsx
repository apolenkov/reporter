"use client";

import type { PublicationReadiness, WeeklyReportReadModel } from "@weeklyreport/shared";
import type { JSX, ReactNode } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useTranslations } from "../../../../i18n/provider";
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
      <dd className="shrink-0 font-semibold tabular-nums text-[var(--color-foreground)]">
        {children}
      </dd>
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
  const t = useTranslations("adminPeriod");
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

function ReadinessNotes({ facts }: { readonly facts: PublicationFacts }) {
  const t = useTranslations("adminPeriod");
  const notes = [
    ...(facts.submitted === 0 ? [t("publishLock.requirementHint")] : []),
    ...(facts.submitted > 0 && facts.submitted < facts.total
      ? [t("publishLock.publishPendingSubtitle")]
      : []),
    ...(facts.readiness && facts.readiness.reopenRequests > 0
      ? [t("publishLock.readinessRequestsNote")]
      : []),
    ...(facts.omittedRecordsNote === undefined ? [] : [facts.omittedRecordsNote]),
  ];
  return notes.map((note) => (
    <p key={note} className="mt-2">
      {note}
    </p>
  ));
}

function ReadinessError({ onReload }: { readonly onReload: () => void }) {
  const t = useTranslations("adminPeriod");
  return (
    <div role="alert" className="mt-2">
      <p className="text-[var(--color-foreground)]">{t("publishLock.readinessError")}</p>
      <button
        type="button"
        onClick={onReload}
        className="btn-press mt-2 inline-flex items-center rounded-[var(--radius-pill)] border border-[var(--color-border)] bg-transparent px-4 py-2 font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] max-md:min-h-[var(--touch-target-min)]"
      >
        {t("publishLock.readinessReload")}
      </button>
    </div>
  );
}

function PublicationReadinessSection({ state }: { readonly state: PublicationFactsState }) {
  const t = useTranslations("adminPeriod");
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

// The one confirmation every publish entry point opens
// (openspec: period-lifecycle-ui, "The publish confirmation states publication
// readiness"). Reopening can be refused, so it makes no reversibility claim.
export function PublishConfirmDialog({
  open,
  periodLabel,
  state,
  isPending,
  failure,
  canConfirm = true,
  testId,
  onConfirm,
  onCancel,
}: PublishConfirmDialogProps): JSX.Element {
  const t = useTranslations("adminPeriod");
  const facts = state.status === "ready" ? state.facts : null;
  return (
    <ConfirmationDialog
      open={open}
      title={t("publishLock.publishTitle")}
      description={
        <>
          {periodLabel ? (
            <p className="mb-1 break-words font-semibold text-[var(--color-foreground)]">
              {periodLabel}
            </p>
          ) : null}
          <p>{t("publishLock.publishConsequence")}</p>
          <PublicationReadinessSection state={state} />
        </>
      }
      confirmLabel={
        facts && isComplete(facts)
          ? t("publishLock.publishAndLock")
          : t("publishLock.publishAnyway")
      }
      pendingLabel={t("confirm.publishPending")}
      isPending={isPending}
      failure={failure}
      confirmDisabled={!canConfirm || facts === null || facts.submitted === 0}
      {...(testId === undefined ? {} : { testId })}
      onClose={onCancel}
      onConfirm={onConfirm}
    />
  );
}
