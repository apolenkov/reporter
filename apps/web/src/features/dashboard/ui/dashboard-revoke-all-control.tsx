"use client";

import type { WeeklyReportReadModel } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@weeklyreport/ui/components/ui/popover";
import { Ellipsis } from "lucide-react";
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
  confirming,
  onOpen,
}: {
  readonly pending: boolean;
  readonly submittedCount: number;
  readonly confirming: boolean;
  readonly onOpen: () => void;
}) {
  const t = useTranslations("headDashboard");
  const title = t("actions.bulkTitle");
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="bare"
          aria-label={title}
          title={title}
          className="inline-flex size-[var(--touch-target-min)] items-center justify-center rounded-[var(--radius)] text-[var(--color-foreground)] hover:bg-[var(--color-surface-hover)]"
        >
          <Ellipsis aria-hidden="true" className="size-5" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        aria-label={title}
        // The confirmation takes the focus; the panel stays for it to come back to.
        onFocusOutside={(event) => {
          if (confirming) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (confirming) event.preventDefault();
        }}
        className="grid justify-items-start gap-2"
      >
        <p className="max-w-xs text-compact text-[var(--color-muted-foreground)]">
          {t("actions.bulkWarning")}
        </p>
        <Button
          type="button"
          variant="destructive-outline"
          size="touch"
          className="rounded-[var(--radius)]"
          onClick={onOpen}
          disabled={pending}
          data-testid="revoke-all-button"
        >
          {t("actions.revokeAllButton", { count: submittedCount })}
        </Button>
      </PopoverContent>
    </Popover>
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
        confirming={open}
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
