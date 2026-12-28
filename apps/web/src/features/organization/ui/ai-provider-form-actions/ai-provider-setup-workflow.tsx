import type { AiProviderConfigurationRead } from "@weeklyreport/shared";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import { Check } from "lucide-react";
import type { JSX } from "react";

import { type AppTranslator, useTranslations } from "../../../../i18n/provider";

type ProviderLifecycle = AiProviderConfigurationRead["lifecycle"] | "none";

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

type SetupStep = Readonly<{ id: string; reserve: string; label: string; detail: string }>;

// The reserve text determines the height when a step detail wraps at large type.
function workflowSteps(readiness: Readiness, t: AppTranslator<"adminAi">): SetupStep[] {
  const { lifecycle } = readiness;
  return [
    {
      id: "configure",
      reserve: t("status.stepConfigureRequired"),
      label: t("status.stepConfigure"),
      detail:
        lifecycle === "none" ? t("status.stepConfigureRequired") : t("status.stepConfigureSaved"),
    },
    {
      id: "test",
      reserve: t("status.stepTestSaveFirst"),
      label: t("status.stepTest"),
      detail: capabilityTestStepDetail(lifecycle, t),
    },
    {
      id: "activate",
      reserve: t("status.stepActivateLocked"),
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

type StepProps = Readonly<{
  loading: boolean;
  step: SetupStep;
  index: number;
  isCurrent: boolean;
  isCompleted: boolean;
}>;

function WorkflowStep({ loading, step, index, isCurrent, isCompleted }: StepProps) {
  const t = useTranslations("adminAi");
  const tone = loading ? "invisible" : stepClassName(isCurrent, isCompleted);
  return (
    <li
      aria-current={isCurrent ? "step" : undefined}
      className={`relative flex min-h-11 items-center gap-2 rounded-[var(--radius-sm)] border px-3 py-2 ${tone}`}
    >
      {loading && <Skeleton className="visible absolute inset-0" />}
      <StepMarker index={index} isCurrent={isCurrent} isCompleted={isCompleted} />
      <span className="min-w-0">
        <span className="block text-[var(--color-foreground)]">{step.label}</span>
        <span
          data-reserve={step.reserve}
          className="grid text-compact after:invisible after:col-start-1 after:row-start-1 after:content-[attr(data-reserve)]"
        >
          <span className="col-start-1 row-start-1">{step.detail}</span>
        </span>
        {isCompleted ? <span className="sr-only">{t("status.stepDone")}</span> : null}
      </span>
    </li>
  );
}

export function SetupWorkflow(readiness: Readonly<Readiness & { loading?: boolean }>): JSX.Element {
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
          loading={readiness.loading === true}
          step={step}
          index={index}
          isCurrent={index === currentIndex}
          isCompleted={index < currentIndex || allCompleted}
        />
      ))}
    </ol>
  );
}
