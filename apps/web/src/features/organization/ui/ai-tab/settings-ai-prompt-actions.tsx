import { type JSX, useState } from "react";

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
    <button
      type="button"
      className="btn-press min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] border border-[var(--color-destructive)] px-4 py-2 text-sm font-semibold text-[var(--color-destructive)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] hover:bg-[var(--color-status-blocked-bg)] disabled:opacity-50"
      disabled={busy}
      onClick={onClick}
    >
      {pending ? t("prompts.discarding") : t("prompts.discard")}
    </button>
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
  const confirmAction = () => {
    if (confirmation === null) return;
    const callbacks: Record<Confirmation, () => void> = {
      activate: onActivate,
      restore: onRestore,
      discard: onDiscard,
    };
    callbacks[confirmation]();
    setConfirmation(null);
  };
  const copy = confirmation === null ? null : getConfirmationCopy(confirmation, t);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        className="btn-press min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-4 py-2 text-sm font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] hover:bg-[var(--color-primary)] disabled:opacity-50"
        disabled={!canDraft || busy}
        onClick={onDraft}
      >
        {draftPending ? t("prompts.saving") : t("prompts.saveDraft")}
      </button>
      <button
        type="button"
        className="btn-press min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
        disabled={!canActivate || busy}
        onClick={() => setConfirmation("activate")}
      >
        {activatePending ? t("prompts.activating") : t("prompts.activate")}
      </button>
      <button
        type="button"
        className="btn-press min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50"
        disabled={!canRestore || busy}
        onClick={() => setConfirmation("restore")}
      >
        {restorePending ? t("prompts.restoring") : t("prompts.restore")}
      </button>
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
