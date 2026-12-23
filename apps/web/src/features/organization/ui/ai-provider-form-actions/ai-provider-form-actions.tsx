"use client";

import type { AiProviderConfigurationRead, AiProviderControlRead } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useId, useState } from "react";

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
    <Button type="button" variant="outline" onClick={onCancel}>
      {t("actions.cancelEdit")}
    </Button>
  );
}

function actionPendingElsewhere(busy: boolean, pending: boolean): boolean {
  return busy && !pending;
}

function SaveDraftAction({
  preparing,
  busy,
  savePending,
  hasChanges,
}: Readonly<{
  preparing: boolean;
  busy: boolean;
  savePending: boolean;
  hasChanges: boolean;
}>) {
  const t = useTranslations("adminAi");
  const tCommon = useTranslations("common");
  const noChangesId = useId();
  const showNoChanges = !hasChanges && !preparing && !busy;
  return (
    <>
      <Button
        type="submit"
        disabled={preparing || !hasChanges || actionPendingElsewhere(busy, savePending)}
        busy={savePending}
        aria-describedby={showNoChanges ? noChangesId : undefined}
      >
        {savePending ? t("actions.saving") : t("actions.saveDraft")}
      </Button>
      {showNoChanges && (
        <span id={noChangesId} className="text-compact text-[var(--color-muted-foreground)]">
          {tCommon("actions.noChangesHint")}
        </span>
      )}
    </>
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
  hasChanges,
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
  hasChanges: boolean;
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
    <div className="flex flex-wrap items-center gap-2">
      <SaveDraftAction
        preparing={preparing}
        busy={busy}
        savePending={savePending}
        hasChanges={hasChanges}
      />
      <Button
        type="button"
        variant="outline"
        disabled={!canTest || actionPendingElsewhere(busy, testPending)}
        busy={testPending}
        aria-describedby="ai-provider-action-guidance"
        onClick={() => {
          if (revisionId) onTest(revisionId);
        }}
      >
        {testButtonLabel(testPending, revision?.latestExecution?.state, t)}
      </Button>
      <Button
        type="button"
        disabled={!canActivate || actionPendingElsewhere(busy, activatePending)}
        busy={activatePending}
        aria-describedby="ai-provider-action-guidance"
        onClick={() => setConfirmation("activate")}
      >
        {activateButtonLabel(activatePending, preparing, t)}
      </Button>
      {availability === "available" && (
        <Button
          type="button"
          variant="outline"
          disabled={actionPendingElsewhere(busy, disablePending)}
          busy={disablePending}
          onClick={() => setConfirmation("disable")}
        >
          {disablePending ? t("actions.disabling") : t("actions.disable")}
        </Button>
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
  hasChanges,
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
  hasChanges: boolean;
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
        hasChanges={hasChanges}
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
      />
    </div>
  );
}
