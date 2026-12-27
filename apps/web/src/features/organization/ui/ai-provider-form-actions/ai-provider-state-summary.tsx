"use client";

import type { AiProviderAvailability, AiProviderConfigurationRead } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import { Check, Pencil } from "lucide-react";
import type { JSX } from "react";

import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import { hasPendingExecution } from "../ai-provider-configuration-fields/ai-provider-configuration-fields.types";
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
    next: key === "disabled" || key === "superseded" ? t(`status.lifecycle.${key}.next`) : null,
  };
};

interface Readiness {
  readonly lifecycle: ProviderLifecycle;
  readonly providerAvailable: boolean;
  readonly executionPending: boolean;
}

const activationStepDetail = (
  { lifecycle, providerAvailable, executionPending }: Readiness,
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

function workflowPosition(
  lifecycle: ProviderLifecycle,
  providerAvailable: boolean,
): { readonly currentIndex: number; readonly allCompleted: boolean } {
  if (lifecycle === "none" || lifecycle === "superseded") {
    return { currentIndex: 0, allCompleted: false };
  }
  if (lifecycle === "draft" || lifecycle === "failed") {
    return { currentIndex: 1, allCompleted: false };
  }
  return { currentIndex: 2, allCompleted: lifecycle === "active" && providerAvailable };
}

function stepClassName(isCurrent: boolean, isCompleted: boolean): string {
  if (isCurrent) {
    return "border-[var(--color-brand-accent)] bg-[var(--color-brand-accent)]/10";
  }
  if (isCompleted) return "border-[var(--color-border)] bg-[var(--color-surface-muted)]";
  return "border-[var(--color-border)] text-[var(--color-muted-foreground)]";
}

function workflowSteps(readiness: Readiness, t: AppTranslator<"adminAi">) {
  const { lifecycle } = readiness;
  return [
    {
      id: "configure",
      label: t("status.stepConfigure"),
      detail:
        lifecycle === "none" ? t("status.stepConfigureRequired") : t("status.stepConfigureSaved"),
    },
    { id: "test", label: t("status.stepTest"), detail: capabilityTestStepDetail(lifecycle, t) },
    {
      id: "activate",
      label: t("status.stepActivate"),
      detail: activationStepDetail(readiness, t),
    },
  ];
}

function StepMarker({
  index,
  isCurrent,
  isCompleted,
}: Readonly<{ index: number; isCurrent: boolean; isCompleted: boolean }>) {
  return (
    <span
      className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
        isCurrent
          ? "bg-[var(--color-brand-accent)] text-[var(--color-primary-foreground)]"
          : "bg-[var(--color-surface-hover)] text-[var(--color-foreground)]"
      }`}
    >
      {isCompleted ? <Check aria-hidden="true" className="size-3.5" /> : index + 1}
    </span>
  );
}

function WorkflowStep({
  step,
  index,
  isCurrent,
  isCompleted,
}: Readonly<{
  step: ReturnType<typeof workflowSteps>[number];
  index: number;
  isCurrent: boolean;
  isCompleted: boolean;
}>) {
  const t = useTranslations("adminAi");
  return (
    <li
      aria-current={isCurrent ? "step" : undefined}
      className={`flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] border px-3 py-2 ${stepClassName(isCurrent, isCompleted)}`}
    >
      <StepMarker index={index} isCurrent={isCurrent} isCompleted={isCompleted} />
      <span className="min-w-0">
        <span className="block text-[var(--color-foreground)]">{step.label}</span>
        <span className="block text-compact">{step.detail}</span>
        {isCompleted ? <span className="sr-only">{t("status.stepDone")}</span> : null}
      </span>
    </li>
  );
}

function SetupWorkflow(readiness: Readonly<Readiness>) {
  const t = useTranslations("adminAi");
  const { currentIndex, allCompleted } = workflowPosition(
    readiness.lifecycle,
    readiness.providerAvailable,
  );
  return (
    <ol
      className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3"
      aria-label={t("status.workflowAria")}
    >
      {workflowSteps(readiness, t).map((step, index) => (
        <WorkflowStep
          key={step.id}
          step={step}
          index={index}
          isCurrent={index === currentIndex}
          isCompleted={index < currentIndex || allCompleted}
        />
      ))}
    </ol>
  );
}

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

function StateHeading({ state }: Readonly<{ state: ReturnType<typeof providerStateCopy> }>) {
  const t = useTranslations("adminAi");
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3
          id="ai-provider-state-heading"
          className="text-base font-semibold text-[var(--color-foreground)]"
        >
          {t("status.heading")}
        </h3>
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

export function AiProviderSummarySkeleton(): JSX.Element {
  const t = useTranslations("adminAi");
  const heading = providerStateCopy("none", false, t);
  const initial = { lifecycle: "none", providerAvailable: false, executionPending: false } as const;
  return (
    <>
      <Skeleton>
        <div className="invisible">
          <StateHeading state={heading} />
        </div>
      </Skeleton>
      <Skeleton className="mt-3 [&>*]:invisible">
        <SetupWorkflow {...initial} />
      </Skeleton>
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
      <StateHeading state={providerStateCopy(lifecycle, providerAvailable, t)} />
      <SetupWorkflow
        lifecycle={lifecycle}
        providerAvailable={providerAvailable}
        executionPending={hasPendingExecution(revision)}
      />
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
