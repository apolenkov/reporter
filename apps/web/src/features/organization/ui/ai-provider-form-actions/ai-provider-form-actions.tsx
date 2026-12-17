"use client";

import type { AiProviderConfigurationRead, AiProviderControlRead } from "@weeklyreport/shared";
import { type JSX, useState } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { hasPendingExecution } from "../ai-provider-configuration-fields.types";

type RevisionRead = AiProviderConfigurationRead;

type Confirmation = "activate" | "disable" | null;

const actionCopy = (
  lifecycle: RevisionRead["lifecycle"] | null,
  revisionId: string | null,
  executionPending: boolean,
  t: AppTranslator<"adminAi">,
): string => {
  if (executionPending) return t("actions.guidancePending");
  if (lifecycle === "validated") return t("actions.guidanceValidated");
  if (lifecycle === "preparing") {
    return t("actions.guidancePreparing");
  }
  if (lifecycle === "active") {
    return t("actions.guidanceActive");
  }
  if (revisionId) return t("actions.guidanceDraft");
  return t("actions.guidanceNew");
};

const testButtonLabel = (
  testPending: boolean,
  state: NonNullable<RevisionRead["latestExecution"]>["state"] | undefined,
  t: AppTranslator<"adminAi">,
): string => {
  if (testPending) return t("actions.testing");
  if (state === "queued") return t("actions.queued");
  if (state === "running") return t("actions.testing");
  return t("actions.test");
};

const activateButtonLabel = (
  pending: boolean,
  preparing: boolean,
  t: AppTranslator<"adminAi">,
): string => {
  if (pending) return t("actions.activating");
  return preparing ? t("actions.resumeActivation") : t("actions.activate");
};

function CancelEditButton({ onCancel }: Readonly<{ onCancel: () => void }>) {
  const t = useTranslations("adminAi");
  return (
    <button
      type="button"
      className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
      onClick={onCancel}
    >
      {t("actions.cancelEdit")}
    </button>
  );
}

function ProviderActionButtons({
  revision,
  revisionId,
  availability,
  busy,
  savePending,
  testPending,
  activatePending,
  disablePending,
  onTest,
  onCancel,
  setConfirmation,
}: Readonly<{
  revision: RevisionRead | null;
  revisionId: string | null;
  availability: AiProviderControlRead["availability"];
  busy: boolean;
  savePending: boolean;
  testPending: boolean;
  activatePending: boolean;
  disablePending: boolean;
  onTest: (revisionId: string) => void;
  onCancel: (() => void) | undefined;
  setConfirmation: (confirmation: Confirmation) => void;
}>) {
  const t = useTranslations("adminAi");
  const preparing = revision?.lifecycle === "preparing";
  const executionPending = hasPendingExecution(revision);
  const canTest = revisionId !== null && !preparing && !executionPending;
  const canActivate =
    !executionPending &&
    (revision?.lifecycle === "validated" || revision?.lifecycle === "preparing");
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="submit"
        className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
        disabled={busy || preparing}
      >
        {savePending ? t("actions.saving") : t("actions.saveDraft")}
      </button>
      <button
        type="button"
        className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50"
        disabled={busy || !canTest}
        aria-describedby="ai-provider-action-guidance"
        onClick={() => {
          if (revisionId) onTest(revisionId);
        }}
      >
        {testButtonLabel(testPending, revision?.latestExecution?.state, t)}
      </button>
      <button
        type="button"
        className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] bg-[var(--color-brand-accent)] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[var(--color-primary)] disabled:cursor-not-allowed disabled:opacity-50"
        disabled={busy || !canActivate}
        aria-describedby="ai-provider-action-guidance"
        onClick={() => setConfirmation("activate")}
      >
        {activateButtonLabel(activatePending, preparing, t)}
      </button>
      {availability === "available" && (
        <button
          type="button"
          className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={busy}
          onClick={() => setConfirmation("disable")}
        >
          {disablePending ? t("actions.disabling") : t("actions.disable")}
        </button>
      )}
      {onCancel && <CancelEditButton onCancel={onCancel} />}
    </div>
  );
}

export function AiProviderActions({
  revision,
  revisionId,
  availability,
  busy,
  savePending,
  testPending,
  activatePending,
  disablePending,
  onTest,
  onActivate,
  onDisable,
  onCancel,
}: Readonly<{
  revision: RevisionRead | null;
  revisionId: string | null;
  availability: AiProviderControlRead["availability"];
  busy: boolean;
  savePending: boolean;
  testPending: boolean;
  activatePending: boolean;
  disablePending: boolean;
  onTest: (revisionId: string) => void;
  onActivate: (revisionId: string) => void;
  onDisable: () => void;
  onCancel: (() => void) | undefined;
}>): JSX.Element {
  const t = useTranslations("adminAi");
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  return (
    <div className="flex flex-col gap-3 border-t border-[var(--color-border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p id="ai-provider-action-guidance" className="text-sm text-[var(--color-muted-foreground)]">
        {actionCopy(revision?.lifecycle ?? null, revisionId, hasPendingExecution(revision), t)}
      </p>
      <ProviderActionButtons
        revision={revision}
        revisionId={revisionId}
        availability={availability}
        busy={busy}
        savePending={savePending}
        testPending={testPending}
        activatePending={activatePending}
        disablePending={disablePending}
        onTest={onTest}
        onCancel={onCancel}
        setConfirmation={setConfirmation}
      />
      <ConfirmationDialog
        open={confirmation !== null}
        onClose={() => setConfirmation(null)}
        onConfirm={() => {
          if (confirmation === "activate" && revision) onActivate(revision.id);
          if (confirmation === "disable") onDisable();
          setConfirmation(null);
        }}
        title={confirmation === "activate" ? t("activateTitle") : t("disableTitle")}
        description={
          confirmation === "activate" ? t("activateDescription") : t("disableDescription")
        }
        confirmLabel={confirmation === "activate" ? t("activateConfirm") : t("disableConfirm")}
        variant={confirmation === "disable" ? "destructive" : "default"}
      />
    </div>
  );
}
