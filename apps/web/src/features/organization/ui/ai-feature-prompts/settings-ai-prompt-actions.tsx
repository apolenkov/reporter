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
  onDraft: () => void;
  onActivate: () => void;
  onRestore: () => void;
  onDiscard: () => void;
}>;

type Confirmation = "activate" | "restore" | "discard";

function getConfirmationCopy(
  confirmation: Confirmation,
  t: AppTranslator<"adminOrg">,
): Readonly<{ title: string; description: string; label: string }> {
  switch (confirmation) {
    case "activate":
      return {
        title: t("prompts.confirmActivateTitle"),
        description: t("prompts.confirmActivateDescription"),
        label: t("prompts.activate"),
      };
    case "restore":
      return {
        title: t("prompts.confirmRestoreTitle"),
        description: t("prompts.confirmRestoreDescription"),
        label: t("prompts.restore"),
      };
    case "discard":
      return {
        title: t("prompts.confirmDiscardTitle"),
        description: t("prompts.confirmDiscardDescription"),
        label: t("prompts.discard"),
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

function confirmPromptAction(
  confirmation: Confirmation | null,
  callbacks: Record<Confirmation, () => void>,
  clear: () => void,
): void {
  if (confirmation === null) return;
  callbacks[confirmation]();
  clear();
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
  onDraft,
  onActivate,
  onRestore,
  onDiscard,
}: PromptActionsProps): JSX.Element {
  const t = useTranslations("adminOrg");
  const tCommon = useTranslations("common");
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const confirmAction = () =>
    confirmPromptAction(
      confirmation,
      { activate: onActivate, restore: onRestore, discard: onDiscard },
      () => setConfirmation(null),
    );
  const copy = confirmation === null ? null : getConfirmationCopy(confirmation, t);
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
        onClick={() => setConfirmation("activate")}
      >
        {activatePending ? t("prompts.activating") : t("prompts.activate")}
      </Button>
      <Button
        type="button"
        variant="outline"
        disabled={!canRestore || (busy && !restorePending)}
        busy={restorePending}
        onClick={() => setConfirmation("restore")}
      >
        {restorePending ? t("prompts.restoring") : t("prompts.restore")}
      </Button>
      {canDiscard && (
        <DiscardButton
          busy={busy}
          pending={discardPending}
          onClick={() => setConfirmation("discard")}
        />
      )}
      {dirty && (
        <span className="text-compact text-[var(--color-muted-foreground)]">
          {t("prompts.unsavedHint")}
        </span>
      )}
      <ConfirmationDialog
        open={confirmation !== null}
        onClose={() => setConfirmation(null)}
        onConfirm={confirmAction}
        title={copy?.title ?? t("prompts.confirmFallbackTitle")}
        description={copy?.description ?? t("prompts.confirmFallbackDescription")}
        confirmLabel={copy?.label ?? tCommon("actions.confirm")}
        variant={confirmation === "discard" ? "destructive" : "default"}
      />
    </div>
  );
}
