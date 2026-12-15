import type { AiProviderConfigurationRead, AiProviderControlRead } from "@weeklyreport/shared";
import type { JSX } from "react";

import { AiProviderOperationError } from "./ai-provider-form-actions/ai-provider-operation-error";

type CapabilityStatus = "passed" | "failed" | "inconclusive";

function capabilityStatusLabel(status: CapabilityStatus): string {
  if (status === "passed") return "Passed";
  if (status === "failed") return "Failed";
  return "Inconclusive";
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

export function AiProviderCardFeedback({
  revision,
  message,
  operationFailed = false,
}: Readonly<{
  revision: AiProviderControlRead["active"] | AiProviderConfigurationRead;
  message: string | null;
  operationFailed?: boolean;
}>): JSX.Element {
  const capabilityResult = revision?.testResult;
  const embeddingStatus = embeddingStatusFor(revision);
  return (
    <>
      {capabilityResult && (
        <div
          className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[var(--radius-sm)] border border-[var(--color-border)] bg-[var(--color-surface-hover)] px-3 py-2 text-xs sm:text-sm"
          data-testid="ai-capability-results"
          aria-label="AI provider capability results"
        >
          <p className="inline-flex items-center gap-1.5">
            <span className="font-semibold">Generation:</span>{" "}
            {capabilityStatusLabel(capabilityResult.generation.status)}
          </p>
          <p className="inline-flex items-center gap-1.5">
            <span className="font-semibold">Embeddings:</span>{" "}
            {revision.embeddings.mode === "reuse_generation"
              ? `Same connection as Generation · ${capabilityStatusLabel(embeddingStatus ?? "inconclusive")}`
              : capabilityStatusLabel(embeddingStatus ?? "inconclusive")}
          </p>
        </div>
      )}
      {revision?.lifecycle === "preparing" && (
        <p
          className="mt-4 border-l-2 border-[var(--color-brand-accent)] pl-3 text-sm text-[var(--color-muted-foreground)]"
          data-testid="ai-preparation-progress"
        >
          Preparation: {revision.progress.completed}/{revision.progress.total} complete;{" "}
          {revision.progress.failed} failed; elapsed {revision.progress.elapsedMs} ms.
        </p>
      )}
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
