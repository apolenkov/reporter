import { Button } from "@weeklyreport/ui/components/ui/button";
import Link from "next/link";
import type { JSX } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useOpenSetupStep } from "../../../hooks/query/use-open-setup-step";
import { setupStepHref } from "../../../model/setup-steps";

/**
 * Outside the Admin page: the open step only, nothing once every step is done, a retry after
 * the step has failed to load. Admin only.
 */
export function OpenSetupStepLink(): JSX.Element | null {
  const t = useTranslations("adminCore");
  const common = useTranslations("common");
  const { step, retry } = useOpenSetupStep();
  if (retry) {
    return (
      <Button type="button" size="touch" onClick={retry}>
        {common("actions.retry")}
      </Button>
    );
  }
  if (!step) return null;
  return (
    <Button asChild size="touch">
      <Link href={setupStepHref(step)}>{t(`setup.steps.${step}`)}</Link>
    </Button>
  );
}
