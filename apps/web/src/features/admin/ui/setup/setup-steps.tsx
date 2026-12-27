import type { AdminSnapshot } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { CircleCheck, CircleDashed } from "lucide-react";
import Link from "next/link";
import { type JSX, useId } from "react";

import { useTranslations } from "../../../../i18n/provider";
import {
  completedSteps,
  openSetupStep,
  SETUP_STEPS,
  type SetupStep,
  setupStepHref,
} from "../../../../shared/model/setup-steps";
import type { AdminTab } from "../../model/admin-tab-dependencies";

const ROW = "flex min-h-(--touch-target-min) items-center gap-2 text-sm text-foreground";

interface StepRowProps {
  readonly step: SetupStep;
  readonly done: boolean;
  readonly current: boolean;
  readonly here: boolean;
}

function StaticStepTitle({
  label,
  done,
  here,
}: {
  readonly label: string;
  readonly done: boolean;
  readonly here: boolean;
}): JSX.Element {
  const t = useTranslations("adminCore");
  return (
    <span
      data-setup-title
      className="flex flex-col items-start text-sm text-foreground sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2"
    >
      <span className={ROW}>{label}</span>
      {done ? <span className="sr-only">{`, ${t("setup.done")}`}</span> : null}
      {here ? <span className="text-muted-foreground">{t("setup.here")}</span> : null}
    </span>
  );
}

// A done step or the tab already displayed is stated, not offered again.
function StepTitle({ step, done, current, here }: StepRowProps): JSX.Element {
  const common = useTranslations("common");
  const label = common(`setupSteps.${step}`);
  if (done || here) return <StaticStepTitle label={label} done={done} here={here} />;
  if (current) {
    return (
      <Button asChild size="touch">
        <Link data-setup-title href={setupStepHref(step)}>
          {label}
        </Link>
      </Button>
    );
  }
  return (
    <Link
      data-setup-title
      href={setupStepHref(step)}
      className={`${ROW} underline underline-offset-4`}
    >
      {label}
    </Link>
  );
}

function StepRow(props: StepRowProps): JSX.Element {
  const t = useTranslations("adminCore");
  const Icon = props.done ? CircleCheck : CircleDashed;
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2">
      <span className="flex min-h-(--touch-target-min) items-center">
        <Icon
          aria-hidden="true"
          className={`size-5 shrink-0 ${props.done ? "text-primary" : "text-muted-foreground"}`}
        />
      </span>
      <div className="flex min-w-0 flex-col items-start gap-2">
        <StepTitle {...props} />
        <p className={`text-sm text-muted-foreground ${props.current ? "" : "hidden sm:block"}`}>
          {t(`setup.why.${props.step}`)}
        </p>
      </div>
    </div>
  );
}

function StepList({
  snapshot,
  current,
  activeTab,
}: {
  readonly snapshot: AdminSnapshot;
  readonly current: SetupStep;
  readonly activeTab?: AdminTab | undefined;
}): JSX.Element {
  const done = completedSteps(snapshot);
  return (
    <ol className="space-y-4">
      {SETUP_STEPS.map((step) => (
        <li key={step} aria-current={step === current ? "step" : undefined}>
          <StepRow
            step={step}
            done={done[step]}
            current={step === current}
            here={step === activeTab}
          />
        </li>
      ))}
    </ol>
  );
}

/** The order of the first launch; it leaves the page once a group, a Reporter, a product and a period exist. */
export function SetupSteps({
  snapshot,
  activeTab,
}: {
  readonly snapshot: AdminSnapshot;
  readonly activeTab?: AdminTab | undefined;
}): JSX.Element | null {
  const t = useTranslations("adminCore");
  const titleId = useId();
  const done = completedSteps(snapshot);
  const current = openSetupStep(snapshot);
  if (current === undefined) return null;
  const progress = t("setup.progress", {
    done: SETUP_STEPS.filter((step) => done[step]).length,
    total: SETUP_STEPS.length,
  });
  return (
    <section
      aria-labelledby={titleId}
      className="space-y-3 rounded-lg border border-border bg-surface-empty p-4"
    >
      <h2 id={titleId} className="text-base font-semibold text-foreground">
        {t("setup.title")}
      </h2>
      <p className="text-sm text-muted-foreground">{progress}</p>
      <StepList snapshot={snapshot} current={current} activeTab={activeTab} />
    </section>
  );
}
