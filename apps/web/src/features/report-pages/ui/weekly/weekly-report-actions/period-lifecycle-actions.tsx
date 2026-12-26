"use client";

import type { JSX, ReactNode } from "react";

import { useAppLocale } from "../../../../../i18n/provider";
import { publishOmissionNote } from "../../../../../shared/lib/format/record-omission-text";
import { PublishLockButton } from "../../../../period";
import { ArchiveRestoreActions } from "../archive-restore-actions";
import type { ReadyWeeklyReportPage } from "../weekly-report-page/weekly-report-page.types";

const PRIMARY_ACTION_SLOT_CLASS = "min-w-0 max-sm:col-span-full max-sm:[&>button]:w-full";
const SECONDARY_ACTION_SLOT_CLASS = "min-w-0 max-sm:col-span-full max-sm:[&_button]:w-full";

function ArchiveSlot({ page }: { readonly page: ReadyWeeklyReportPage }): JSX.Element {
  return (
    <div className={page.archived ? PRIMARY_ACTION_SLOT_CLASS : SECONDARY_ACTION_SLOT_CLASS}>
      <ArchiveRestoreActions
        archived={page.archived}
        periodStatus={page.periodStatus}
        periodLabel={page.periodLabel}
        onArchive={page.handlers.archive}
        onClearFailure={page.handlers.clearFailures}
        onRestore={page.handlers.restore}
        mutationState={page.mutationState}
      />
    </div>
  );
}

function PublishSlot({ page }: { readonly page: ReadyWeeklyReportPage }): JSX.Element {
  const locale = useAppLocale();
  return (
    <div
      className={`${PRIMARY_ACTION_SLOT_CLASS} [&_button]:min-h-[var(--touch-target-min)] [&_button]:rounded-[var(--radius)]`}
    >
      <PublishLockButton
        pendingCount={page.pendingCount}
        totalLeads={page.total}
        periodStatus={page.periodStatus}
        onPublish={page.handlers.publish}
        onReopen={page.handlers.reopen}
        isPending={page.mutationState.isLifecyclePending}
        failure={page.mutationState.publishOrReopenFailure}
        onClearFailure={page.handlers.clearFailures}
        canPublish={page.canPublishReport}
        periodLabel={page.periodLabel}
        readiness={page.publicationReadiness}
        omittedRecordsNote={publishOmissionNote(page.publicationOmissions, locale)}
        refreshRequired={
          page.stale ? { retrying: page.stale.retrying, onRetry: page.stale.retry } : undefined
        }
      />
    </div>
  );
}

interface LifecycleSlots {
  readonly archivePrimary: boolean;
  readonly archiveSecondary: boolean;
  readonly publish: boolean;
}

function lifecycleSlots(page: ReadyWeeklyReportPage): LifecycleSlots {
  const canMutate = page.canMutatePeriod;
  const showArchive = canMutate && (page.archived || page.periodStatus === "published");
  return {
    archivePrimary: page.archived && showArchive,
    archiveSecondary: !page.archived && showArchive,
    publish: canMutate && !(page.archived && page.periodStatus === "published"),
  };
}

export function PeriodLifecycleActions({
  page,
  exportAction,
}: {
  readonly page: ReadyWeeklyReportPage;
  readonly exportAction?: ReactNode;
}): JSX.Element {
  const slots = lifecycleSlots(page);
  return (
    <>
      {slots.archivePrimary ? <ArchiveSlot page={page} /> : null}
      {slots.publish ? <PublishSlot page={page} /> : null}
      {exportAction ? (
        <div className={`${SECONDARY_ACTION_SLOT_CLASS} max-sm:[&>button]:w-full`}>
          {exportAction}
        </div>
      ) : null}
      {slots.archiveSecondary ? <ArchiveSlot page={page} /> : null}
    </>
  );
}
