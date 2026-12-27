import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import type { JSX, ReactNode } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { SectionHeading } from "../ai-provider-configuration-fields/ai-provider-configuration-fields.controls";
import { AiProviderSummarySkeleton } from "./ai-provider-state-summary";

// Use the translated copy to reserve wrapped lines, including at larger text sizes.
function FieldSkeleton({ label, hint }: Readonly<{ label: string; hint?: string }>) {
  return (
    <div className="flex min-w-0 flex-col gap-1 text-compact">
      <Skeleton className="w-fit font-semibold">
        <span className="invisible">{label}</span>
      </Skeleton>
      <Skeleton className="min-h-(--touch-target-min) border border-transparent py-1.5 text-base md:min-h-9 md:text-sm">
        &nbsp;
      </Skeleton>
      {hint && (
        <Skeleton>
          <span className="invisible">{hint}</span>
        </Skeleton>
      )}
    </div>
  );
}

function GenerationSkeleton() {
  const t = useTranslations("adminAi");
  return (
    <div className="flex flex-col gap-4 rounded-[var(--radius)] bg-[var(--color-surface-hover)]/60 p-4 sm:p-5">
      <SectionHeading
        title={t("fields.generationTitle")}
        description={t("fields.generationDescription")}
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <FieldSkeleton label={t("fields.provider")} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <FieldSkeleton label={t("fields.plannerModel")} />
        <FieldSkeleton label={t("fields.answerModel")} />
      </div>
      <FieldSkeleton label={t("fields.reasoning")} hint={t("fields.reasoningHint")} />
      <FieldSkeleton
        label={t("fields.generationCredential")}
        hint={t("fields.credentialEncryptHint")}
      />
    </div>
  );
}

function EmbeddingsSkeleton() {
  const t = useTranslations("adminAi");
  return (
    <div className="flex flex-col gap-4 rounded-[var(--radius)] bg-[var(--color-surface-hover)]/60 p-4 sm:p-5">
      <SectionHeading
        title={t("fields.embeddingsTitle")}
        description={t("fields.embeddingsDescription")}
      />
      <FieldSkeleton label={t("fields.embeddingConnection")} />
      <FieldSkeleton label={t("fields.embeddingModel")} />
    </div>
  );
}

function ActionSkeleton({ label, pending }: Readonly<{ label: string; pending: string }>) {
  return (
    <Skeleton
      data-action-placeholder=""
      className="grid min-h-9 max-w-full shrink-0 items-center rounded-pill border border-transparent px-4 py-1.5 text-center text-sm font-semibold max-md:min-h-(--touch-target-min)"
    >
      <span className="invisible col-start-1 row-start-1 h-0 min-w-0 overflow-hidden ps-6">
        {pending}
      </span>
      <span className="invisible col-start-1 row-start-1 min-w-0 [overflow-wrap:anywhere]">
        {label}
      </span>
    </Skeleton>
  );
}

function ActionsSkeleton() {
  const t = useTranslations("adminAi");
  return (
    <div className="flex flex-col gap-3 border-t border-[var(--color-border)] pt-4 sm:flex-row sm:items-center sm:justify-between">
      <Skeleton data-testid="ai-action-guidance-placeholder" className="text-sm">
        <span className="invisible">{t("actions.guidanceNew")}</span>
      </Skeleton>
      <div className="flex flex-wrap items-center gap-2">
        <ActionSkeleton label={t("actions.saveDraft")} pending={t("actions.saving")} />
        <ActionSkeleton label={t("actions.test")} pending={t("actions.testing")} />
        <ActionSkeleton label={t("actions.activate")} pending={t("actions.activating")} />
      </div>
    </div>
  );
}

export function AiProviderSkeleton({ error }: Readonly<{ error?: ReactNode }>): JSX.Element {
  const t = useTranslations("adminAi");
  return (
    <div className="grid" role={error ? undefined : "status"}>
      {error ? (
        <div className="col-start-1 row-start-1 self-start">{error}</div>
      ) : (
        <span className="sr-only">{t("loading")}</span>
      )}
      <div
        aria-hidden="true"
        className={`col-start-1 row-start-1 min-w-0 ${error ? "invisible" : ""}`}
      >
        <div
          className="mb-4 border-b border-[var(--color-border)] pb-4"
          data-testid="ai-summary-placeholder"
        >
          <AiProviderSummarySkeleton />
        </div>
        <div className="flex flex-col gap-5">
          <div data-testid="ai-form-placeholder" className="grid gap-4 lg:grid-cols-2">
            <GenerationSkeleton />
            <EmbeddingsSkeleton />
          </div>
          <ActionsSkeleton />
        </div>
      </div>
    </div>
  );
}
