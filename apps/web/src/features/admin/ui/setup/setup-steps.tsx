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

const ROW = "flex min-h-(--touch-target-min) items-center gap-2 text-sm text-foreground";

// A done step is stated, not offered again.
function StepRow({ step, done, current }: StepRowProps): JSX.Element {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  if (done) {
    return (
      <span className={ROW}>
        <CircleCheck aria-hidden="true" className="size-5 shrink-0 text-primary" />
        <span>{common(`setupSteps.${step}`)}</span>
        <span className="sr-only">{`, ${t("setup.done")}`}</span>
      </span>
    );
  }
  if (current) {
    return (
      <Button asChild size="touch">
        <Link href={setupStepHref(step)}>{common(`setupSteps.${step}`)}</Link>
      </Button>
    );
  }
  return (
    <Link href={setupStepHref(step)} className={`${ROW} underline underline-offset-4`}>
      <CircleDashed aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      <span>{common(`setupSteps.${step}`)}</span>
    </Link>
  );
}

interface StepRowProps {
  readonly step: SetupStep;
  readonly done: boolean;
  readonly current: boolean;
}

/** The order of the first launch; it leaves the page once a group, a Reporter, a product and a period exist. */
export function SetupSteps({ snapshot }: { readonly snapshot: AdminSnapshot }): JSX.Element | null {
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
      <ol className="space-y-1">
        {SETUP_STEPS.map((step) => (
          <li key={step} aria-current={step === current ? "step" : undefined}>
            <StepRow step={step} done={done[step]} current={step === current} />
            <p className="text-sm text-muted-foreground">{t(`setup.why.${step}`)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
