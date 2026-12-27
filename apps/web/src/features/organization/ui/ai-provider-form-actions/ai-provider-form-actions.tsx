"use client";

import type { AiProviderConfigurationRead, AiProviderControlRead } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useId, useState } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { hasPendingExecution } from "../ai-provider-configuration-fields/ai-provider-configuration-fields.types";
import { actionCopy, testButtonLabel } from "./ai-provider-action-labels";

type RevisionRead = AiProviderConfigurationRead;

type Confirmation = "activate" | "disable" | null;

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

function NoChangesHint({ id }: Readonly<{ id: string }>) {
  const tCommon = useTranslations("common");
  return (
    <span id={id} className="text-compact text-[var(--color-muted-foreground)]">
      {tCommon("actions.noChangesHint")}
    </span>
  );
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
  const noChangesId = useId();
  const showNoChanges = !hasChanges && !preparing && !busy;
  return (
    <>
      <Button
        type="submit"
        disabled={preparing || !hasChanges || actionPendingElsewhere(busy, savePending)}
        busy={savePending}
        pendingLabel={t("actions.saving")}
        aria-describedby={showNoChanges ? noChangesId : undefined}
      >
        {t("actions.saveDraft")}
      </Button>
      {showNoChanges && <NoChangesHint id={noChangesId} />}
    </>
  );
}

type ActionsProps = Readonly<{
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
}>;

type RequestConfirmation = Readonly<{ setConfirmation: (confirmation: Confirmation) => void }>;

function TestButton({ revision, revisionId, busy, testPending, onTest }: ActionsProps) {
  const t = useTranslations("adminAi");
  const preparing = revision?.lifecycle === "preparing";
  const canTest = revisionId !== null && !preparing && !hasPendingExecution(revision);
  return (
    <Button
      type="button"
      variant="outline"
      disabled={!canTest || actionPendingElsewhere(busy, testPending)}
      busy={testPending}
      pendingLabel={t("actions.testing")}
      aria-describedby="ai-provider-action-guidance"
      onClick={() => {
        if (revisionId) onTest(revisionId);
      }}
    >
      {testButtonLabel(revision?.latestExecution?.state, t)}
    </Button>
  );
}

function ActivateButton({
  revision,
  busy,
  activatePending,
  setConfirmation,
}: ActionsProps & RequestConfirmation) {
  const t = useTranslations("adminAi");
  const preparing = revision?.lifecycle === "preparing";
  const canActivate =
    !hasPendingExecution(revision) &&
    (revision?.lifecycle === "validated" || revision?.lifecycle === "preparing");
  return (
    <Button
      type="button"
      disabled={!canActivate || actionPendingElsewhere(busy, activatePending)}
      busy={activatePending}
      pendingLabel={t("actions.activating")}
      aria-describedby="ai-provider-action-guidance"
      onClick={() => {
        setConfirmation("activate");
      }}
    >
      {preparing ? t("actions.resumeActivation") : t("actions.activate")}
    </Button>
  );
}

function DisableButton({
  busy,
  disablePending,
  setConfirmation,
}: ActionsProps & RequestConfirmation) {
  const t = useTranslations("adminAi");
  return (
    <Button
      type="button"
      variant="outline"
      disabled={actionPendingElsewhere(busy, disablePending)}
      busy={disablePending}
      pendingLabel={t("actions.disabling")}
      onClick={() => {
        setConfirmation("disable");
      }}
    >
      {t("actions.disable")}
    </Button>
  );
}

function ProviderActionButtons(props: ActionsProps & RequestConfirmation) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <SaveDraftAction
        preparing={props.revision?.lifecycle === "preparing"}
        busy={props.busy}
        savePending={props.savePending}
        hasChanges={props.hasChanges}
      />
      <TestButton {...props} />
      <ActivateButton {...props} />
      {props.availability === "available" && <DisableButton {...props} />}
      {props.onCancel && <CancelEditButton onCancel={props.onCancel} />}
    </div>
  );
}

function ActionConfirmation({
  confirmation,
  revision,
  onActivate,
  onDisable,
  setConfirmation,
}: ActionsProps & RequestConfirmation & Readonly<{ confirmation: Confirmation }>) {
  const t = useTranslations("adminAi");
  const activating = confirmation === "activate";
  return (
    <ConfirmationDialog
      open={confirmation !== null}
      onClose={() => {
        setConfirmation(null);
      }}
      onConfirm={() => {
        if (activating && revision) onActivate(revision.id);
        if (confirmation === "disable") onDisable();
        setConfirmation(null);
      }}
      title={activating ? t("activateTitle") : t("disableTitle")}
      description={activating ? t("activateDescription") : t("disableDescription")}
      confirmLabel={activating ? t("activateConfirm") : t("disableConfirm")}
    />
  );
}

export function AiProviderActions(props: ActionsProps): JSX.Element {
  const { revision, revisionId } = props;
  const t = useTranslations("adminAi");
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  const situation = {
    lifecycle: revision?.lifecycle ?? null,
    revisionId,
    executionPending: hasPendingExecution(revision),
  };
  return (
    <div className="flex flex-col gap-3 border-t border-[var(--color-border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
      <p id="ai-provider-action-guidance" className="text-sm text-[var(--color-muted-foreground)]">
        {actionCopy(situation, t)}
      </p>
      <ProviderActionButtons {...props} setConfirmation={setConfirmation} />
      <ActionConfirmation
        {...props}
        confirmation={confirmation}
        setConfirmation={setConfirmation}
      />
    </div>
  );
}
