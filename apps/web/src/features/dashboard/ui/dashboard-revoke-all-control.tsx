"use client";

import type { WeeklyReportReadModel } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useState } from "react";

import { useTranslations } from "../../../i18n/provider";
import { ConfirmationDialog } from "../../../shared/ui/dialogs/confirmation-dialog";

interface DashboardRevokeAllControlProps {
  readonly pending: boolean;
  readonly report?: WeeklyReportReadModel | undefined;
  readonly submittedCount: number;
  // Reason of the last refused revoke, shown in the open confirmation.
  readonly failure?: string | undefined;
  readonly onRevokeAll: (reportId: string, onSuccess: () => void) => void;
  readonly onClearFailure?: (() => void) | undefined;
}

function BulkRevokeSection({
  pending,
  submittedCount,
  onOpen,
}: {
  readonly pending: boolean;
  readonly submittedCount: number;
  readonly onOpen: () => void;
}) {
  const t = useTranslations("headDashboard");
  // Explicit button disclosure: <details>/<summary> reads as a false affordance
  // to tooling and carries no aria-expanded state for screen readers.
  const [expanded, setExpanded] = useState(false);
  return (
    <section
      aria-label={t("actions.bulkTitle")}
      className="rounded-[var(--radius)] border border-dashed border-[var(--color-border)] bg-[var(--color-surface-muted)] px-4 py-3"
    >
      <Button
        type="button"
        variant="bare"
        aria-expanded={expanded}
        aria-controls="bulk-actions-panel"
        onClick={() => setExpanded((prev) => !prev)}
        className="flex min-h-8 items-center gap-1.5 text-compact font-semibold text-[var(--color-muted-foreground)]"
      >
        <span aria-hidden="true">{expanded ? "▾" : "▸"}</span>
        {t("actions.bulkTitle")}
      </Button>
      {expanded ? (
        <div
          id="bulk-actions-panel"
          className="mt-3 flex flex-wrap items-center justify-between gap-3"
        >
          <p className="text-compact text-[var(--color-muted-foreground)]">
            {t("actions.bulkWarning")}
          </p>
          <Button
            type="button"
            variant="destructive-outline"
            size="touch"
            onClick={onOpen}
            disabled={pending}
            data-testid="revoke-all-button"
          >
            {t("actions.revokeAllButton", { count: submittedCount })}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

export function DashboardRevokeAllControl({
  pending,
  report,
  submittedCount,
  failure,
  onRevokeAll,
  onClearFailure,
}: DashboardRevokeAllControlProps): JSX.Element | null {
  const t = useTranslations("headDashboard");
  const [open, setOpen] = useState(false);
  const canRevoke = Boolean(report && report.periodStatus !== "published" && submittedCount > 0);
  // A sent request keeps its confirmation even when a refetch empties the list.
  if (!report || !(canRevoke || pending)) return null;

  return (
    <>
      <BulkRevokeSection
        pending={pending}
        submittedCount={submittedCount}
        onOpen={() => {
          onClearFailure?.();
          setOpen(true);
        }}
      />
      <ConfirmationDialog
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={() => onRevokeAll(report.reportId, () => setOpen(false))}
        title={t("actions.revokeAllDialogTitle")}
        description={t("actions.revokeAllDialogDescription", { count: submittedCount })}
        confirmLabel={t("actions.revokeAllConfirm", { count: submittedCount })}
        pendingLabel={t("actions.revoking")}
        isPending={pending}
        failure={failure}
        variant="destructive"
      />
    </>
  );
}
