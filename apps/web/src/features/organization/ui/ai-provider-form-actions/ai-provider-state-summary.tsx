"use client";

import type { AiProviderAvailability, AiProviderConfigurationRead } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import { Pencil } from "lucide-react";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { hasPendingExecution } from "../ai-provider-configuration-fields/ai-provider-configuration-fields.types";
import { profileLabel } from "./ai-provider-form";
import { SetupWorkflow } from "./ai-provider-setup-workflow";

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
    next: key === "disabled" || key === "superseded" ? t(`status.lifecycle.${key}.next`) : null,
  };
};

type ActiveActionsProps = Readonly<{
  providerAvailable: boolean;
  disablePending: boolean;
  onEdit: () => void;
  onDisable: () => void;
}>;

function ActiveActions({
  providerAvailable,
  disablePending,
  onEdit,
  onDisable,
}: ActiveActionsProps) {
  const t = useTranslations("adminAi");
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" variant="outline" onClick={onEdit}>
        <Pencil aria-hidden="true" className="size-4" />
        {t("status.editConfig")}
      </Button>
      {providerAvailable && (
        <Button type="button" variant="outline" onClick={onDisable} disabled={disablePending}>
          {t("status.disable")}
        </Button>
      )}
    </div>
  );
}

function ActiveProviderSummary({
  revision,
  showActiveActions,
  ...actions
}: ActiveActionsProps &
  Readonly<{ revision: AiProviderConfigurationRead; showActiveActions: boolean }>) {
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
      {showActiveActions && <ActiveActions {...actions} />}
    </div>
  );
}

function StateDetails({ state }: Readonly<{ state: ReturnType<typeof providerStateCopy> }>) {
  const t = useTranslations("adminAi");
  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <span className="rounded-[var(--radius-pill)] border border-[var(--color-border)] px-3 py-1 text-sm font-semibold text-[var(--color-foreground)]">
          {state.label}
        </span>
        <p className="text-sm text-[var(--color-muted-foreground)]">{state.detail}</p>
      </div>
      {state.next ? (
        <p className="mt-3 text-sm font-medium text-[var(--color-foreground)]">
          {t("status.nextPrefix", { text: state.next })}
        </p>
      ) : null}
    </>
  );
}

function StatusTitle() {
  const t = useTranslations("adminAi");
  return (
    <h3
      id="ai-provider-state-heading"
      className="text-base font-semibold text-[var(--color-foreground)]"
    >
      {t("status.heading")}
    </h3>
  );
}

export function AiProviderSummarySkeleton(): JSX.Element {
  return (
    <>
      <Skeleton>
        <div className="invisible">
          <StatusTitle />
        </div>
      </Skeleton>
      <SetupWorkflow lifecycle="none" providerAvailable={false} executionPending={false} loading />
    </>
  );
}

type StateSummaryProps = Readonly<{
  lifecycle: AiProviderConfigurationRead["lifecycle"] | "none";
  availability: AiProviderAvailability;
  revision: AiProviderConfigurationRead | null;
  onEdit: () => void;
  onDisable: () => void;
  disablePending: boolean;
  showActiveActions: boolean;
}>;

function StateSection({
  lifecycle,
  availability,
  revision,
}: Pick<StateSummaryProps, "lifecycle" | "availability" | "revision">) {
  const t = useTranslations("adminAi");
  const providerAvailable = availability === "available";
  return (
    <section
      className="mb-4 border-b border-[var(--color-border)] pb-4"
      aria-labelledby="ai-provider-state-heading"
      data-testid="ai-provider-state-summary"
    >
      <StatusTitle />
      <SetupWorkflow
        lifecycle={lifecycle}
        providerAvailable={providerAvailable}
        executionPending={hasPendingExecution(revision)}
      />
      <StateDetails state={providerStateCopy(lifecycle, providerAvailable, t)} />
    </section>
  );
}

export function AiProviderStateSummary({
  lifecycle,
  availability,
  revision,
  ...actions
}: StateSummaryProps): JSX.Element {
  const active = lifecycle === "active" && revision;
  return (
    <>
      <StateSection lifecycle={lifecycle} availability={availability} revision={revision} />
      {active && (
        <ActiveProviderSummary
          {...actions}
          revision={revision}
          providerAvailable={availability === "available"}
        />
      )}
    </>
  );
}
