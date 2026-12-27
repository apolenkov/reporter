"use client";

import type { AiProviderConfigurationRead, AiProviderControlRead } from "@weeklyreport/shared";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../i18n/provider";
import { AiProviderOperationError } from "./ai-provider-form-actions/ai-provider-operation-error";

type CapabilityStatus = "passed" | "failed" | "inconclusive";

function capabilityStatusLabel(status: CapabilityStatus, t: AppTranslator<"adminAi">): string {
  if (status === "passed") return t("feedback.statusPassed");
  if (status === "failed") return t("feedback.statusFailed");
  return t("feedback.statusInconclusive");
}

function embeddingStatusFor(
  revision: AiProviderControlRead["active"] | AiProviderConfigurationRead | null | undefined,
): CapabilityStatus | null {
  if (!revision?.testResult) return null;
  if (revision.embeddings.mode === "reuse_generation") {
    return revision.testResult.generation.status;
  }
  return revision.testResult.embeddings.status;
}

type FeedbackRevision = AiProviderControlRead["active"] | AiProviderConfigurationRead;

function CapabilityResults({ revision }: Readonly<{ revision: FeedbackRevision }>) {
  const t = useTranslations("adminAi");
  const capabilityResult = revision?.testResult;
  if (!capabilityResult) return null;
  const embeddingStatus = embeddingStatusFor(revision);
  const embeddingStatusText = capabilityStatusLabel(embeddingStatus ?? "inconclusive", t);
  return (
    <div
      className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-hover)] px-3 py-2 text-compact sm:text-sm"
      role="group"
      data-testid="ai-capability-results"
      aria-label={t("feedback.resultsAria")}
    >
      <p className="inline-flex items-center gap-1.5">
        <span className="font-semibold">{t("feedback.generationLabel")}</span>{" "}
        {capabilityStatusLabel(capabilityResult.generation.status, t)}
      </p>
      <p className="inline-flex items-center gap-1.5">
        <span className="font-semibold">{t("feedback.embeddingsLabel")}</span>{" "}
        {revision.embeddings.mode === "reuse_generation"
          ? t("feedback.sameConnectionStatus", { status: embeddingStatusText })
          : embeddingStatusText}
      </p>
    </div>
  );
}

function PreparationProgress({ revision }: Readonly<{ revision: FeedbackRevision }>) {
  const t = useTranslations("adminAi");
  if (revision?.lifecycle !== "preparing") return null;
  return (
    <p
      className="mt-4 border-l-2 border-[var(--color-brand-accent)] pl-3 text-sm text-[var(--color-muted-foreground)]"
      data-testid="ai-preparation-progress"
    >
      {t("feedback.preparationProgress", {
        completed: revision.progress.completed,
        total: revision.progress.total,
        failed: revision.progress.failed,
        elapsedMs: revision.progress.elapsedMs,
      })}
    </p>
  );
}

export function AiProviderCardFeedback({
  revision,
  message,
  operationFailed = false,
}: Readonly<{
  revision: FeedbackRevision;
  message: string | null;
  operationFailed?: boolean;
}>): JSX.Element {
  return (
    <>
      <CapabilityResults revision={revision} />
      <PreparationProgress revision={revision} />
      {message && !operationFailed && (
        <p
          className="mt-4 border-l-2 border-[var(--color-brand-accent)] pl-3 text-sm text-[var(--color-muted-foreground)]"
          role="status"
        >
          {message}
        </p>
      )}
      <AiProviderOperationError message={message} visible={operationFailed} />
    </>
  );
}
