"use client";

import type { WeeklyReportReadModel } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@weeklyreport/ui/components/ui/popover";
import { Ellipsis } from "lucide-react";
import { type Dispatch, type JSX, type SetStateAction, useState } from "react";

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

interface BulkRevokeProps {
  readonly pending: boolean;
  readonly submittedCount: number;
  readonly confirming: boolean;
  readonly onOpen: () => void;
}

// The confirmation takes the focus; the panel stays for it to come back to.
function BulkRevokePanel({ pending, submittedCount, confirming, onOpen }: BulkRevokeProps) {
  const t = useTranslations("headDashboard");
  const keepWhileConfirming = (event: Event): void => {
    if (confirming) event.preventDefault();
  };
  return (
    <PopoverContent
      align="end"
      aria-label={t("actions.bulkTitle")}
      onFocusOutside={keepWhileConfirming}
      onInteractOutside={keepWhileConfirming}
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
  );
}

function BulkRevokeSection({ pending, submittedCount, confirming, onOpen }: BulkRevokeProps) {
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
      <BulkRevokePanel
        pending={pending}
        submittedCount={submittedCount}
        confirming={confirming}
        onOpen={onOpen}
      />
    </Popover>
  );
}

interface RevokeAllDialogProps {
  readonly open: boolean;
  readonly pending: boolean;
  readonly submittedCount: number;
  readonly failure: string | undefined;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

function RevokeAllDialog(dialog: RevokeAllDialogProps) {
  const t = useTranslations("headDashboard");
  const count = dialog.submittedCount;
  return (
    <ConfirmationDialog
      open={dialog.open}
      onClose={dialog.onClose}
      onConfirm={dialog.onConfirm}
      title={t("actions.revokeAllDialogTitle")}
      description={t("actions.revokeAllDialogDescription", { count })}
      confirmLabel={t("actions.revokeAllConfirm", { count })}
      pendingLabel={t("actions.revoking")}
      isPending={dialog.pending}
      failure={dialog.failure}
      variant="destructive"
    />
  );
}

// Binds the confirmation's two dismissals to the panel's open state.
function revokeDialogProps(args: {
  readonly open: boolean;
  readonly report: WeeklyReportReadModel;
  readonly control: DashboardRevokeAllControlProps;
  readonly onDismiss: Dispatch<SetStateAction<boolean>>;
}) {
  const { open, report, control, onDismiss } = args;
  return {
    open,
    onClose: () => {
      onDismiss(false);
    },
    onConfirm: () => {
      control.onRevokeAll(report.reportId, () => {
        onDismiss(false);
      });
    },
    submittedCount: control.submittedCount,
    pending: control.pending,
    failure: control.failure,
  };
}

// A sent request keeps its confirmation even when a refetch empties the list.
export function DashboardRevokeAllControl(
  control: DashboardRevokeAllControlProps,
): JSX.Element | null {
  const { pending, report, submittedCount } = control;
  const [open, setOpen] = useState(false);
  const canRevoke = Boolean(report && report.periodStatus !== "published" && submittedCount > 0);
  if (!report || !(canRevoke || pending)) return null;

  return (
    <>
      <BulkRevokeSection
        pending={pending}
        submittedCount={submittedCount}
        confirming={open}
        onOpen={() => {
          control.onClearFailure?.();
          setOpen(true);
        }}
      />
      <RevokeAllDialog {...revokeDialogProps({ open, report, control, onDismiss: setOpen })} />
    </>
  );
}
