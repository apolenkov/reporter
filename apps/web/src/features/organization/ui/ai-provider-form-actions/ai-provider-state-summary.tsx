"use client";

import type { AiProviderAvailability, AiProviderConfigurationRead } from "@weeklyreport/shared";
import { Pencil } from "lucide-react";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { hasPendingExecution } from "../ai-provider-configuration-fields.types";
import { profileLabel } from "./ai-provider-form";

type ProviderLifecycle = AiProviderConfigurationRead["lifecycle"] | "none";
type ProviderStateKey = ProviderLifecycle | "disabled";

const providerStateCopy = (
  lifecycle: ProviderLifecycle,
  providerAvailable: boolean,
  t: AppTranslator<"adminAi">,
) => {
  const key: ProviderStateKey =
    lifecycle === "active" && !providerAvailable ? "disabled" : lifecycle;
  return {
    label: t(`status.lifecycle.${key}.label`),
    detail: t(`status.lifecycle.${key}.detail`),
    next: t(`status.lifecycle.${key}.next`),
  };
};

const activationStepDetail = (
  lifecycle: ProviderLifecycle,
  providerAvailable: boolean,
  executionPending: boolean,
  t: AppTranslator<"adminAi">,
): string => {
  if (executionPending) return t("status.stepActivateWaiting");
  if (lifecycle === "validated" || lifecycle === "preparing") {
    return t("status.stepActivateAvailable");
  }
  if (lifecycle === "active") {
    return providerAvailable ? t("status.stepActivateAlready") : t("status.stepActivateDisabled");
  }
  return t("status.stepActivateLocked");
};

function capabilityTestStepDetail(
  lifecycle: ProviderLifecycle,
  t: AppTranslator<"adminAi">,
): string {
  if (lifecycle === "draft" || lifecycle === "failed") return t("status.stepTestRequired");
  if (lifecycle === "none") return t("status.stepTestSaveFirst");
  return t("status.stepTestCompleted");
}

function SetupWorkflow({
  lifecycle,
  providerAvailable,
  executionPending,
}: Readonly<{
  lifecycle: ProviderLifecycle;
  providerAvailable: boolean;
  executionPending: boolean;
}>) {
  const t = useTranslations("adminAi");
  return (
    <ol className="mt-4 grid gap-2 text-sm sm:grid-cols-3" aria-label={t("status.workflowAria")}>
      {[
        {
          id: "configure",
          label: t("status.stepConfigure"),
          detail:
            lifecycle === "none"
              ? t("status.stepConfigureRequired")
              : t("status.stepConfigureSaved"),
        },
        {
          id: "test",
          label: t("status.stepTest"),
          detail: capabilityTestStepDetail(lifecycle, t),
        },
        {
          id: "activate",
          label: t("status.stepActivate"),
          detail: activationStepDetail(lifecycle, providerAvailable, executionPending, t),
        },
      ].map(({ id, label, detail }, index) => (
        <li
          key={id}
          className="flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--color-border)] px-3 py-2 text-[var(--color-muted-foreground)]"
        >
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[var(--color-surface-hover)] text-xs font-semibold text-[var(--color-foreground)]">
            {index + 1}
          </span>
          <span className="min-w-0">
            <span className="block text-[var(--color-foreground)]">{label}</span>
            <span className="block text-compact">{detail}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

function ActiveProviderSummary({
  revision,
  providerAvailable,
  showActiveActions,
  disablePending,
  onEdit,
  onDisable,
}: Readonly<{
  revision: AiProviderConfigurationRead;
  providerAvailable: boolean;
  showActiveActions: boolean;
  disablePending: boolean;
  onEdit: () => void;
  onDisable: () => void;
}>) {
  const t = useTranslations("adminAi");
  const locale = useAppLocale();
  return (
    <div
      className="mb-5 flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-sm)] bg-[var(--color-surface-hover)]/60 p-4"
      data-testid="ai-provider-active-summary"
    >
      <div className="min-w-0 text-sm text-[var(--color-muted-foreground)]">
        <p className="font-semibold text-[var(--color-foreground)]">
          {profileLabel(revision.generation.profile, locale)}
        </p>
        <p className="mt-1 break-words">
          {t("status.activeSummaryModels", {
            answerModel: revision.generation.answerModel,
            embeddingModel: revision.embeddings.model,
          })}
        </p>
        <p className="mt-1">{t("status.credentialsMasked")}</p>
      </div>
      {showActiveActions && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)]"
            onClick={onEdit}
          >
            <Pencil aria-hidden="true" className="size-4" />
            {t("status.editConfig")}
          </button>
          {providerAvailable && (
            <button
              type="button"
              className="btn-press inline-flex min-h-[var(--touch-target-min)] items-center rounded-[var(--radius-pill)] border border-[var(--color-border)] px-4 py-2 text-sm font-semibold text-[var(--color-foreground)] transition-colors hover:bg-[var(--color-surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] disabled:cursor-not-allowed disabled:opacity-50"
              onClick={onDisable}
              disabled={disablePending}
            >
              {t("status.disable")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function AiProviderStateSummary({
  lifecycle,
  availability,
  revision,
  onEdit,
  onDisable,
  disablePending,
  showActiveActions,
}: Readonly<{
  lifecycle: AiProviderConfigurationRead["lifecycle"] | "none";
  availability: AiProviderAvailability;
  revision: AiProviderConfigurationRead | null;
  onEdit: () => void;
  onDisable: () => void;
  disablePending: boolean;
  showActiveActions: boolean;
}>): JSX.Element {
  const t = useTranslations("adminAi");
  const providerAvailable = availability === "available";
  const state = providerStateCopy(lifecycle, providerAvailable, t);
  const executionPending = hasPendingExecution(revision);
  const active = lifecycle === "active" && revision;
  return (
    <>
      <section
        className="mb-5 border-b border-[var(--color-border)] pb-5"
        aria-labelledby="ai-provider-state-heading"
        data-testid="ai-provider-state-summary"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3
              id="ai-provider-state-heading"
              className="text-base font-semibold text-[var(--color-foreground)]"
            >
              {t("status.heading")}
            </h3>
            <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">{state.detail}</p>
          </div>
          <span className="rounded-[var(--radius-pill)] border border-[var(--color-border)] px-3 py-1 text-sm font-semibold text-[var(--color-foreground)]">
            {state.label}
          </span>
        </div>
        <p className="mt-3 text-sm font-medium text-[var(--color-foreground)]">
          {t("status.nextPrefix", {
            text: executionPending ? t("status.nextWaitTest") : state.next,
          })}
        </p>
        <SetupWorkflow
          lifecycle={lifecycle}
          providerAvailable={providerAvailable}
          executionPending={executionPending}
        />
      </section>
      {active && (
        <ActiveProviderSummary
          revision={revision}
          providerAvailable={providerAvailable}
          showActiveActions={showActiveActions}
          disablePending={disablePending}
          onEdit={onEdit}
          onDisable={onDisable}
        />
      )}
    </>
  );
}
