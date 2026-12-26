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
      pendingLabel={t("prompts.discarding")}
      onClick={onClick}
    >
      {t("prompts.discard")}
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

type SaveDraftActionProps = Pick<
  PromptActionsProps,
  "canDraft" | "draftPending" | "busy" | "dirty" | "onDraft"
>;

function SaveDraftAction({ canDraft, draftPending, busy, dirty, onDraft }: SaveDraftActionProps) {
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
        pendingLabel={t("prompts.saving")}
        aria-describedby={showNoChanges ? noChangesId : undefined}
        onClick={onDraft}
      >
        {t("prompts.saveDraft")}
      </Button>
      {showNoChanges && (
        <span id={noChangesId} className="text-compact text-[var(--color-muted-foreground)]">
          {tCommon("actions.noChangesHint")}
        </span>
      )}
    </>
  );
}

function ServingButton({
  allowed,
  busy,
  pending,
  label,
  pendingLabel,
  onClick,
}: Readonly<{
  allowed: boolean;
  busy: boolean;
  pending: boolean;
  label: string;
  pendingLabel: string;
  onClick: () => void;
}>) {
  return (
    <Button
      type="button"
      variant="outline"
      disabled={!allowed || (busy && !pending)}
      busy={pending}
      pendingLabel={pendingLabel}
      onClick={onClick}
    >
      {label}
    </Button>
  );
}

function DiscardAction({
  actions,
  open,
}: Readonly<{ actions: PromptActionsProps; open: (next: Confirmation) => void }>) {
  if (!actions.canDiscard) return null;
  return (
    <DiscardButton
      busy={actions.busy}
      pending={actions.discardPending}
      onClick={() => {
        open("discard");
      }}
    />
  );
}

interface ServingActionsProps {
  readonly actions: PromptActionsProps;
  readonly open: (next: Confirmation) => void;
}
function ServingActions({ actions, open }: ServingActionsProps) {
  const t = useTranslations("adminOrg");
  const { busy, activatePending, restorePending } = actions;
  return (
    <>
      <ServingButton
        allowed={actions.canActivate}
        busy={busy}
        pending={activatePending}
        label={t("prompts.activate")}
        pendingLabel={t("prompts.activating")}
        onClick={() => {
          open("activate");
        }}
      />
      <ServingButton
        allowed={actions.canRestore}
        busy={busy}
        pending={restorePending}
        label={t("prompts.restore")}
        pendingLabel={t("prompts.restoring")}
        onClick={() => {
          open("restore");
        }}
      />
      <DiscardAction actions={actions} open={open} />
    </>
  );
}

function OpenConfirmation({
  confirmation,
  actions,
  close,
}: Readonly<{ confirmation: Confirmation; actions: PromptActionsProps; close: () => void }>) {
  const pending = {
    activate: actions.activatePending,
    restore: actions.restorePending,
    discard: actions.discardPending,
  };
  return (
    <PromptConfirmation
      confirmation={confirmation}
      isPending={pending[confirmation]}
      failure={actions.failures[confirmation]}
      onClose={close}
      onConfirm={() => {
        actions.onConfirmed(confirmation, close);
      }}
    />
  );
}

function usePromptConfirmation(onOpen: PromptActionsProps["onConfirmationOpen"]) {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const close = () => {
    setConfirmation(null);
  };
  const open = (next: Confirmation) => {
    onOpen(next);
    setConfirmation(next);
  };
  return { confirmation, open, close };
}

export function PromptActions(props: PromptActionsProps): JSX.Element {
  const { busy, canDraft, draftPending, dirty, onDraft, onConfirmationOpen } = props;
  const t = useTranslations("adminOrg");
  const { confirmation, open, close } = usePromptConfirmation(onConfirmationOpen);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SaveDraftAction
        canDraft={canDraft}
        draftPending={draftPending}
        busy={busy}
        dirty={dirty}
        onDraft={onDraft}
      />
      <ServingActions actions={props} open={open} />
      {dirty && (
        <span className="text-compact text-[var(--color-muted-foreground)]">
          {t("prompts.unsavedHint")}
        </span>
      )}
      {confirmation !== null && (
        <OpenConfirmation confirmation={confirmation} actions={props} close={close} />
      )}
    </div>
  );
}
