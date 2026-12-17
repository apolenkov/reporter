"use client";

import type { AiProviderControlRead } from "@weeklyreport/shared";
import { type JSX, useState } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { ConfirmationDialog } from "../../../../shared/ui/dialogs/confirmation-dialog";
import { embeddingDimensionsLabel } from "../ai-provider-configuration-fields.types";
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

function RetainedRevisionRow({
  revision,
  busy,
  restorePending,
  discardPending,
  onRequest,
}: Readonly<{
  revision: AiProviderControlRead["revisions"][number];
  busy: boolean;
  restorePending: boolean;
  discardPending: boolean;
  onRequest: (action: "restore" | "discard") => void;
}>) {
  const t = useTranslations("adminAi");
  const locale = useAppLocale();
  return (
    <div className="flex flex-col gap-2 border-t border-[var(--color-border)] py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between">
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
      {revision.lifecycle === "superseded" && (
        <button
          type="button"
          className="btn-press min-h-[var(--touch-target-min)] shrink-0 rounded-[var(--radius-pill)] border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] hover:bg-[var(--color-surface-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={busy}
          onClick={() => onRequest("restore")}
        >
          {restorePending ? t("diagnostics.restoring") : t("diagnostics.restore")}
        </button>
      )}
      {(revision.lifecycle === "draft" || revision.lifecycle === "failed") && (
        <button
          type="button"
          className="btn-press min-h-[var(--touch-target-min)] shrink-0 rounded-[var(--radius-pill)] border border-[var(--color-destructive)] px-4 py-2 text-sm font-semibold text-[var(--color-destructive)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-status-blocked-bg)] hover:bg-[var(--color-status-blocked-bg)] disabled:cursor-not-allowed disabled:opacity-50"
          disabled={busy}
          onClick={() => onRequest("discard")}
        >
          {discardPending ? t("diagnostics.discarding") : t("diagnostics.discard")}
        </button>
      )}
    </div>
  );
}

export function AiProviderRetainedRevisions({
  revisions,
  activeRevisionId,
  busy,
  restorePendingRevisionId,
  discardPendingRevisionId,
  onRestore,
  onDiscard,
}: AiProviderRetainedRevisionsProps): JSX.Element | null {
  const t = useTranslations("adminAi");
  const [confirmation, setConfirmation] = useState<{
    action: "restore" | "discard";
    revisionId: string;
  } | null>(null);
  const retained = revisions.filter(({ id }) => id !== activeRevisionId);
  if (retained.length === 0) return null;

  return (
    <section className="flex flex-col gap-3 border-t border-[var(--color-border)] pt-4">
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
      {retained.map((revision) => (
        <RetainedRevisionRow
          key={revision.id}
          revision={revision}
          busy={busy}
          restorePending={restorePendingRevisionId === revision.id}
          discardPending={discardPendingRevisionId === revision.id}
          onRequest={(action) => setConfirmation({ action, revisionId: revision.id })}
        />
      ))}
      <ConfirmationDialog
        open={confirmation !== null}
        onClose={() => setConfirmation(null)}
        onConfirm={() => {
          if (!confirmation) return;
          if (confirmation.action === "restore") onRestore(confirmation.revisionId);
          else onDiscard(confirmation.revisionId);
          setConfirmation(null);
        }}
        title={
          confirmation?.action === "restore"
            ? t("diagnostics.restoreTitle")
            : t("diagnostics.discardTitle")
        }
        description={
          confirmation?.action === "restore"
            ? t("diagnostics.restoreDescription")
            : t("diagnostics.discardDescription")
        }
        confirmLabel={
          confirmation?.action === "restore" ? t("diagnostics.restore") : t("diagnostics.discard")
        }
        variant={confirmation?.action === "discard" ? "destructive" : "default"}
      />
    </section>
  );
}
