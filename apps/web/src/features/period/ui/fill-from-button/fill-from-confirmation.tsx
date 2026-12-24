"use client";

import Link from "next/link";
import { type JSX, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { mutationErrorMessage } from "../../../../shared/lib/errors/mutation-error-message";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { REPORTS_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import type { ReportPeriod } from "../../../report-sections";

export type FillFromHandler = (sourceSectionId: string) => void | Promise<void>;

interface FillFromConfirmationState {
  period: ReportPeriod | null;
  open: boolean;
  pending: boolean;
  error: string | null;
  request: (next: ReportPeriod | undefined) => void;
  confirm: () => void;
  cancel: () => void;
}

interface FillFromRun {
  readonly sourceSectionId: string;
  readonly onFillFrom: FillFromHandler;
  readonly dismiss: () => void;
  readonly setError: (error: string) => void;
  readonly setPending: (pending: boolean) => void;
  readonly t: AppTranslator<"leadPeriod">;
}

async function runFillFrom(run: FillFromRun) {
  try {
    await run.onFillFrom(run.sourceSectionId);
    run.dismiss();
  } catch (error: unknown) {
    run.setError(mutationErrorMessage(error, run.t("errors.fillFailedTryAgain")));
  } finally {
    run.setPending(false);
  }
}

function useFillFromDialogState() {
  const [period, setPeriod] = useState<ReportPeriod | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dismiss = () => {
    setOpen(false);
    setPeriod(null);
    setError(null);
  };
  // No period means there is nothing to fill from — stay closed.
  const request = (next: ReportPeriod | undefined) => {
    if (!next) return;
    setPeriod(next);
    setError(null);
    setOpen(true);
  };
  return { period, open, error, setError, dismiss, request };
}

export function useFillFromConfirmation(
  onFillFrom: FillFromHandler | undefined,
): FillFromConfirmationState {
  const t = useTranslations("leadPeriod");
  const { period, open, error, setError, dismiss, request } = useFillFromDialogState();
  const [pending, setPending] = useState(false);

  return {
    period,
    open,
    pending,
    error,
    request,
    confirm: () => {
      const sourceSectionId = period?.sourceSectionId;
      if (!sourceSectionId || !onFillFrom) {
        dismiss();
        return;
      }
      setPending(true);
      setError(null);
      void runFillFrom({ sourceSectionId, onFillFrom, dismiss, setError, setPending, t });
    },
    cancel: dismiss,
  };
}

// Fill From copies finished records only. The source week's unfinished drafts
// stay there; the note points at History, where their author can read them.
function UncopiedDraftsNote({ count }: { readonly count: number }) {
  const t = useTranslations("leadPeriod");
  if (count === 0) return null;
  return (
    <p className="mb-2 text-sm text-[var(--color-muted-foreground)]">
      {t("fillFrom.draftsNote", { count })}
      <Link
        href={REPORTS_ROUTE}
        className="font-semibold text-[var(--color-brand-accent)] underline underline-offset-2"
      >
        {t("fillFrom.historyLink")}
      </Link>
      .
    </p>
  );
}

function ConfirmDescription({ period }: { readonly period: ReportPeriod }) {
  const t = useTranslations("leadPeriod");
  return (
    <>
      {t("fillFrom.confirmPrefix")}
      <strong>
        {period.weekLabel} ({period.dateRange})
      </strong>
      {t("fillFrom.confirmSuffix")}
    </>
  );
}

interface FillFromConfirmDialogProps {
  readonly period: ReportPeriod | null;
  readonly open: boolean;
  readonly pending: boolean;
  readonly error: string | null;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
}

export function FillFromConfirmDialog(props: FillFromConfirmDialogProps): JSX.Element | null {
  const { period, error } = props;
  const t = useTranslations("leadPeriod");
  if (!period) return null;
  return (
    <ConfirmationDialog
      open={props.open}
      title={t("fillFrom.confirmTitle", { week: period.weekLabel })}
      description={<ConfirmDescription period={period} />}
      confirmLabel={t("fillFrom.confirmLabel")}
      isPending={props.pending}
      onConfirm={props.onConfirm}
      onClose={props.onClose}
    >
      <UncopiedDraftsNote count={period.retainedDraftCount ?? 0} />
      {error ? (
        <p role="alert" className="text-sm text-[var(--color-destructive)]">
          {error}
        </p>
      ) : null}
    </ConfirmationDialog>
  );
}
