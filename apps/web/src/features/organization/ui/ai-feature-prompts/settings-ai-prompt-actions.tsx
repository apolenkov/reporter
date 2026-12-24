import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useId, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";

type PromptActionsProps = Readonly<{
  busy: boolean;
  canDraft: boolean;
  canActivate: boolean;
  canRestore: boolean;
  canDiscard: boolean;
  draftPending: boolean;
  activatePending: boolean;
  restorePending: boolean;
  discardPending: boolean;
  dirty: boolean;
  /** The reason the last confirmed action failed; the open window names it. */
  failures: Readonly<Record<Confirmation, string | undefined>>;
  onDraft: () => void;
  /** Sends the confirmed action and calls `close` once the server accepts it. */
  onConfirmed: (confirmation: Confirmation, close: () => void) => void;
  onConfirmationOpen: (confirmation: Confirmation) => void;
}>;

export type Confirmation = "activate" | "restore" | "discard";

function getConfirmationCopy(
  confirmation: Confirmation,
  t: AppTranslator<"adminOrg">,
): Readonly<{ title: string; description: string; label: string; pendingLabel: string }> {
  switch (confirmation) {
    case "activate":
      return {
        title: t("prompts.confirmActivateTitle"),
        description: t("prompts.confirmActivateDescription"),
        label: t("prompts.activate"),
        pendingLabel: t("prompts.activating"),
      };
    case "restore":
      return {
        title: t("prompts.confirmRestoreTitle"),
        description: t("prompts.confirmRestoreDescription"),
        label: t("prompts.restore"),
        pendingLabel: t("prompts.restoring"),
      };
    case "discard":
      return {
        title: t("prompts.confirmDiscardTitle"),
        description: t("prompts.confirmDiscardDescription"),
        label: t("prompts.discard"),
        pendingLabel: t("prompts.discarding"),
      };
  }
}

function DiscardButton({
  busy,
  pending,
  onClick,
}: Readonly<{ busy: boolean; pending: boolean; onClick: () => void }>) {
  const t = useTranslations("adminOrg");
  return (
    <Button
      type="button"
      variant="destructive-outline"
      disabled={busy && !pending}
      busy={pending}
      onClick={onClick}
    >
      {pending ? t("prompts.discarding") : t("prompts.discard")}
    </Button>
  );
}

function PromptConfirmation({
  confirmation,
  isPending,
  failure,
  onClose,
  onConfirm,
}: Readonly<{
  confirmation: Confirmation;
  isPending: boolean;
  failure: string | undefined;
  onClose: () => void;
  onConfirm: () => void;
}>) {
  const t = useTranslations("adminOrg");
  const copy = getConfirmationCopy(confirmation, t);
  return (
    <ConfirmationDialog
      open
      onClose={onClose}
      onConfirm={onConfirm}
      title={copy.title}
      description={copy.description}
      confirmLabel={copy.label}
      pendingLabel={copy.pendingLabel}
      isPending={isPending}
      failure={failure}
      variant={confirmation === "discard" ? "destructive" : "default"}
    />
  );
}

function SaveDraftAction({
  canDraft,
  draftPending,
  busy,
  dirty,
  onDraft,
}: Readonly<{
  canDraft: boolean;
  draftPending: boolean;
  busy: boolean;
  dirty: boolean;
  onDraft: () => void;
}>) {
  const t = useTranslations("adminOrg");
  const tCommon = useTranslations("common");
  const noChangesId = useId();
  const showNoChanges = canDraft && !dirty && !busy;
  return (
    <>
      <Button
        type="button"
        disabled={!canDraft || !dirty || (busy && !draftPending)}
        busy={draftPending}
        aria-describedby={showNoChanges ? noChangesId : undefined}
        onClick={onDraft}
      >
        {draftPending ? t("prompts.saving") : t("prompts.saveDraft")}
      </Button>
      {showNoChanges && (
        <span id={noChangesId} className="text-compact text-[var(--color-muted-foreground)]">
          {tCommon("actions.noChangesHint")}
        </span>
      )}
    </>
  );
}

export function PromptActions({
  busy,
  canDraft,
  canActivate,
  canRestore,
  canDiscard,
  draftPending,
  activatePending,
  restorePending,
  discardPending,
  dirty,
  failures,
  onDraft,
  onConfirmed,
  onConfirmationOpen,
}: PromptActionsProps): JSX.Element {
  const t = useTranslations("adminOrg");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const close = () => setConfirmation(null);
  const open = (next: Confirmation) => {
    onConfirmationOpen(next);
    setConfirmation(next);
  };
  const pending = { activate: activatePending, restore: restorePending, discard: discardPending };
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SaveDraftAction
        canDraft={canDraft}
        draftPending={draftPending}
        busy={busy}
        dirty={dirty}
        onDraft={onDraft}
      />
      <Button
        type="button"
        variant="outline"
        disabled={!canActivate || (busy && !activatePending)}
        busy={activatePending}
        onClick={() => open("activate")}
      >
        {activatePending ? t("prompts.activating") : t("prompts.activate")}
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={!canRestore || (busy && !restorePending)}
        busy={restorePending}
        onClick={() => open("restore")}
      >
        {restorePending ? t("prompts.restoring") : t("prompts.restore")}
      </Button>
      {canDiscard && (
        <DiscardButton busy={busy} pending={discardPending} onClick={() => open("discard")} />
      )}
      {dirty && (
        <span className="text-compact text-[var(--color-muted-foreground)]">
          {t("prompts.unsavedHint")}
        </span>
      )}
      {confirmation !== null && (
        <PromptConfirmation
          confirmation={confirmation}
          isPending={pending[confirmation]}
          failure={failures[confirmation]}
          onClose={close}
          onConfirm={() => onConfirmed(confirmation, close)}
        />
      )}
    </div>
  );
}
