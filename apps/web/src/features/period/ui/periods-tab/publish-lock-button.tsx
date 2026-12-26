"use client";

import type { PeriodStatus, PublicationReadiness } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { TooltipProvider } from "@weeklyreport/ui/components/ui/sheet/tooltip";
import {
  type ComponentProps,
  type JSX,
  type RefObject,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import { useTranslations } from "../../../../i18n/provider";
import { PageStaleContext } from "../../../../shared/ui/feedback/stale-data/page-stale";
import { ReasonTooltip } from "../../../../shared/ui/report-shell/reason-tooltip";
import { PublishConfirmDialog } from "../dialogs/publish-confirm-dialog";
import { focusWasDropped, ReopenPeriodControl } from "../dialogs/reopen-period-control";

interface PublishLockButtonProps {
  readonly pendingCount: number;
  readonly totalLeads: number;
  readonly periodStatus: PeriodStatus;
  // `onSuccess` closes the dialog and arms the focus hand-off: a failed mutation
  // keeps the dialog and must not leave a request that a later foreign status
  // change would consume.
  readonly onPublish: (onSuccess: () => void) => void;
  // Reopen unlocks a published period behind a confirm gate; it deletes nothing.
  readonly onReopen: (onSuccess: () => void) => void;
  readonly isPending?: boolean;
  // Reason of the last refused publish or reopen, shown in its dialog.
  readonly failure?: string | undefined;
  readonly onClearFailure?: (() => void) | undefined;
  readonly canPublish?: boolean;
  readonly publishDisabledReason?: string;
  readonly periodLabel?: string | undefined;
  readonly readiness?: PublicationReadiness | undefined;
  // Unfinished risks and decisions that publishing leaves out, already worded.
  readonly omittedRecordsNote?: string | undefined;
  // The report on screen could not be refreshed: nothing is published from old data.
  readonly refreshRequired?: RefreshRequired | undefined;
}

interface RefreshRequired {
  readonly retrying: boolean;
  readonly onRetry: () => void;
}

// Publishing and reopening swap one button for the other. Each hand-off is armed
// by its own success and gives the focus the replaced button held to the new one.
function useFocusHandOff(periodStatus: PeriodStatus, canPublish: boolean) {
  const publishButtonRef = useRef<HTMLButtonElement>(null);
  const focusPublishRef = useRef(false);
  const focusReopenRef = useRef(false);
  const takeReopenRequest = useCallback(() => {
    const requested = focusReopenRef.current;
    focusReopenRef.current = false;
    return requested;
  }, []);
  const armPublish = useCallback(() => {
    focusPublishRef.current = true;
  }, []);
  const armReopen = useCallback(() => {
    focusReopenRef.current = true;
  }, []);

  // There is nothing to publish until a section is submitted again (reopen
  // resets sections to draft), so the page takes focus instead of <body>.
  useEffect(() => {
    if (periodStatus === "published" || !focusPublishRef.current) return;
    focusPublishRef.current = false;
    if (!focusWasDropped()) return;
    if (canPublish) publishButtonRef.current?.focus();
    else document.getElementById("main-content")?.focus();
  }, [canPublish, periodStatus]);

  return { publishButtonRef, takeReopenRequest, armPublish, armReopen };
}

// The page already holds every number the dialog names, so it never loads.
function readyState({
  pendingCount,
  totalLeads,
  readiness,
  omittedRecordsNote,
}: Pick<
  PublishLockButtonProps,
  "pendingCount" | "totalLeads" | "readiness" | "omittedRecordsNote"
>): ComponentProps<typeof PublishConfirmDialog>["state"] {
  return {
    status: "ready",
    facts: {
      submitted: totalLeads - pendingCount,
      total: totalLeads,
      readiness,
      omittedRecordsNote,
    },
  };
}

interface PublishTriggerProps {
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly canPublish: boolean;
  readonly isPending: boolean;
  readonly disabledReason: string | undefined;
  readonly onOpen: () => void;
}

// Not natively disabled while ineligible: focus returns here when eligibility
// is lost under an open confirmation.
function PublishTrigger(props: PublishTriggerProps) {
  const { buttonRef, canPublish, isPending, disabledReason, onOpen } = props;
  const t = useTranslations("periodActions");
  const reason = canPublish ? undefined : (disabledReason ?? t("publishLock.requirementHint"));
  return (
    <TooltipProvider>
      <ReasonTooltip reason={reason}>
        <Button
          ref={buttonRef}
          type="button"
          size="sm"
          onClick={() => {
            if (canPublish) onOpen();
          }}
          busy={isPending}
          aria-disabled={!canPublish}
        >
          {canPublish ? t("publishLock.publishAndLock") : t("publishLock.nothingToPublish")}
        </Button>
      </ReasonTooltip>
    </TooltipProvider>
  );
}

// The publish confirmation: whether it is open and what closes it.
function usePublishDialog(button: PublishLockButtonProps) {
  const { periodStatus, onPublish, onClearFailure, failure } = button;
  const { isPending = false, canPublish = true } = button;
  const [showDialog, setShowDialog] = useState(false);
  const handOff = useFocusHandOff(periodStatus, canPublish);
  const canConfirm = canPublish && !button.refreshRequired && periodStatus !== "published";
  function confirm() {
    if (!canConfirm) return;
    onPublish(() => {
      setShowDialog(false);
      handOff.armReopen();
    });
  }
  function cancel() {
    setShowDialog(false);
    onClearFailure?.();
    if (periodStatus === "published") handOff.armReopen();
  }
  function open() {
    onClearFailure?.();
    setShowDialog(true);
  }

  // Retire confirmation intent when nothing is left to publish: eligibility is
  // lost or someone else published. A request already sent keeps its dialog
  // until the server answers, and a refusal until the reader closes it.
  if (showDialog && !canConfirm && !isPending && failure === undefined) setShowDialog(false);

  return { showDialog, canConfirm, confirm, cancel, open, handOff };
}

interface PublishFlowProps {
  readonly button: PublishLockButtonProps;
  readonly dialog: ReturnType<typeof usePublishDialog>;
}

// Natively disabled: there is nothing to explain on hover, the reason stands beside it.
function PublishWaitsForRefresh({ refresh }: { readonly refresh: RefreshRequired }) {
  const pageStale = useContext(PageStaleContext);
  const t = useTranslations("periodActions");
  const tc = useTranslations("common");
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" disabled>
        {t("publishLock.publishAndLock")}
      </Button>
      <span className="text-compact text-[var(--color-muted-foreground)]">
        {t("publishLock.refreshFirst")}
      </span>
      {!pageStale && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          busy={refresh.retrying}
          onClick={refresh.onRetry}
        >
          {tc("actions.retry")}
        </Button>
      )}
    </span>
  );
}

function PublishFlow({ button, dialog }: PublishFlowProps): JSX.Element {
  const { pendingCount, totalLeads, readiness, omittedRecordsNote, failure } = button;
  const { isPending = false, canPublish = true } = button;
  return (
    <>
      {button.refreshRequired ? (
        <PublishWaitsForRefresh refresh={button.refreshRequired} />
      ) : (
        <PublishTrigger
          buttonRef={dialog.handOff.publishButtonRef}
          canPublish={canPublish}
          isPending={isPending}
          disabledReason={button.publishDisabledReason}
          onOpen={dialog.open}
        />
      )}

      <PublishConfirmDialog
        open={dialog.showDialog}
        periodLabel={button.periodLabel}
        state={readyState({ pendingCount, totalLeads, readiness, omittedRecordsNote })}
        isPending={isPending}
        failure={failure}
        canConfirm={dialog.canConfirm}
        onConfirm={dialog.confirm}
        onCancel={dialog.cancel}
      />
    </>
  );
}

export function PublishLockButton(props: PublishLockButtonProps): JSX.Element {
  const { periodStatus, onReopen, isPending = false, failure, onClearFailure } = props;
  const dialog = usePublishDialog(props);

  if (periodStatus === "published" && !dialog.showDialog) {
    return (
      <ReopenPeriodControl
        onReopen={(onSuccess) => {
          onReopen(() => {
            onSuccess();
            dialog.handOff.armPublish();
          });
        }}
        isPending={isPending}
        failure={failure}
        onClearFailure={onClearFailure}
        takeFocusRequest={dialog.handOff.takeReopenRequest}
      />
    );
  }

  return <PublishFlow button={props} dialog={dialog} />;
}
