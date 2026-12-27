"use client";

import type { AiProviderControlRead } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { type JSX, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { embeddingDimensionsLabel } from "../ai-provider-configuration-fields/ai-provider-configuration-fields.types";
import { profileLabel } from "./ai-provider-form";

type AiProviderRetainedRevisionsProps = Readonly<{
  revisions: AiProviderControlRead["revisions"];
  activeRevisionId: string | null;
  busy: boolean;
  restorePendingRevisionId: string | null;
  discardPendingRevisionId: string | null;
  onRestore: (revisionId: string) => void;
  onDiscard: (revisionId: string) => void;
}>;

type Revision = AiProviderControlRead["revisions"][number];
type RetainedAction = "restore" | "discard";

interface Confirmation {
  readonly action: RetainedAction;
  readonly revisionId: string;
}

function RevisionDescription({ revision }: Readonly<{ revision: Revision }>) {
  const t = useTranslations("adminAi");
  const locale = useAppLocale();
  return (
    <div className="text-[var(--color-muted-foreground)]">
      <span className="font-medium text-[var(--color-foreground)]">
        {profileLabel(revision.generation.profile, locale)}
      </span>{" "}
      · {revision.lifecycle} · {revision.embeddings.model} /{" "}
      {embeddingDimensionsLabel(revision.embeddings.dimensions, locale)}
      {revision.lifecycle === "preparing" && (
        <span data-testid="ai-retained-preparation-progress">
          {t("diagnostics.retainedProgress", {
            completed: revision.progress.completed,
            total: revision.progress.total,
            failed: revision.progress.failed,
            elapsedMs: revision.progress.elapsedMs,
          })}
        </span>
      )}
    </div>
  );
}

function RowAction({
  action,
  busy,
  pending,
  onRequest,
}: Readonly<{
  action: RetainedAction;
  busy: boolean;
  pending: boolean;
  onRequest: (action: RetainedAction) => void;
}>) {
  const t = useTranslations("adminAi");
  const pendingKey = action === "restore" ? "diagnostics.restoring" : "diagnostics.discarding";
  return (
    <Button
      type="button"
      variant={action === "restore" ? "outline" : "destructive-outline"}
      className="shrink-0"
      disabled={busy && !pending}
      busy={pending}
      pendingLabel={t(pendingKey)}
      onClick={() => {
        onRequest(action);
      }}
    >
      {t(`diagnostics.${action}`)}
    </Button>
  );
}

function RetainedRevisionRow({
  revision,
  busy,
  restorePending,
  discardPending,
  onRequest,
}: Readonly<{
  revision: Revision;
  busy: boolean;
  restorePending: boolean;
  discardPending: boolean;
  onRequest: (action: RetainedAction) => void;
}>) {
  const discardable = revision.lifecycle === "draft" || revision.lifecycle === "failed";
  return (
    <div className="flex flex-col gap-2 border-t border-[var(--color-border)] py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
      <RevisionDescription revision={revision} />
      {revision.lifecycle === "superseded" && (
        <RowAction action="restore" busy={busy} pending={restorePending} onRequest={onRequest} />
      )}
      {discardable && (
        <RowAction action="discard" busy={busy} pending={discardPending} onRequest={onRequest} />
      )}
    </div>
  );
}

function RetainedHeading() {
  const t = useTranslations("adminAi");
  return (
    <div>
      <p className="text-xs font-semibold tracking-[0.12em] text-[var(--color-muted-foreground)] uppercase">
        {t("diagnostics.previousEyebrow")}
      </p>
      <h4 className="mt-1 text-sm font-semibold text-[var(--color-foreground)]">
        {t("diagnostics.retainedTitle")}
      </h4>
      <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
        {t("diagnostics.retainedDescription")}
      </p>
    </div>
  );
}

function RetainedConfirmation({
  confirmation,
  onClose,
  onRestore,
  onDiscard,
}: Pick<AiProviderRetainedRevisionsProps, "onRestore" | "onDiscard"> &
  Readonly<{ confirmation: Confirmation | null; onClose: () => void }>) {
  const t = useTranslations("adminAi");
  const restoring = confirmation?.action === "restore";
  return (
    <ConfirmationDialog
      open={confirmation !== null}
      onClose={onClose}
      onConfirm={() => {
        if (!confirmation) return;
        if (confirmation.action === "restore") onRestore(confirmation.revisionId);
        else onDiscard(confirmation.revisionId);
        onClose();
      }}
      title={restoring ? t("diagnostics.restoreTitle") : t("diagnostics.discardTitle")}
      description={
        restoring ? t("diagnostics.restoreDescription") : t("diagnostics.discardDescription")
      }
      confirmLabel={restoring ? t("diagnostics.restore") : t("diagnostics.discard")}
      variant={confirmation?.action === "discard" ? "destructive" : "default"}
    />
  );
}

type RetainedRowsProps = AiProviderRetainedRevisionsProps &
  Readonly<{ onRequest: (confirmation: Confirmation) => void }>;

function RetainedRows({ onRequest, ...props }: RetainedRowsProps) {
  return props.revisions
    .filter(({ id }) => id !== props.activeRevisionId)
    .map((revision) => (
      <RetainedRevisionRow
        key={revision.id}
        revision={revision}
        busy={props.busy}
        restorePending={props.restorePendingRevisionId === revision.id}
        discardPending={props.discardPendingRevisionId === revision.id}
        onRequest={(action) => {
          onRequest({ action, revisionId: revision.id });
        }}
      />
    ));
}

export function AiProviderRetainedRevisions(
  props: AiProviderRetainedRevisionsProps,
): JSX.Element | null {
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  if (props.revisions.every(({ id }) => id === props.activeRevisionId)) return null;

  return (
    <section className="flex flex-col gap-3 border-t border-[var(--color-border)] pt-4">
      <RetainedHeading />
      <RetainedRows {...props} onRequest={setConfirmation} />

      <RetainedConfirmation
        confirmation={confirmation}
        onClose={() => {
          setConfirmation(null);
        }}
        onRestore={props.onRestore}
        onDiscard={props.onDiscard}
      />
    </section>
  );
}
