import { Button } from "@weeklyreport/ui/components/ui/button";
import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import Link from "next/link";
import { type JSX, useContext } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useOpenSetupStep } from "../../../../shared/hooks/query/use-open-setup-step";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { setupStepHref } from "../../../../shared/model/setup-steps";

// Only an open step is offered; with every step done there is nothing to repeat.
function OpenStepLink(): JSX.Element | null {
  const t = useTranslations("adminCore");
  const { step } = useOpenSetupStep();
  if (!step) return null;
  return (
    <Button asChild size="touch">
      <Link href={setupStepHref(step)}>{t(`setup.steps.${step}`)}</Link>
    </Button>
  );
}

/** An empty review queue: the Admin gets the open step, a Head learns whom to wait for. */
export function EmptyQueue({ allSubmitted }: { readonly allSubmitted: boolean }): JSX.Element {
  const t = useTranslations("headDashboard");
  const isAdmin = useContext(SessionContext)?.user?.role === "admin";
  if (allSubmitted) {
    return <EmptyState title={t("queue.emptyPending")} className="mb-3" />;
  }
  return (
    <EmptyState
      title={t("queue.empty")}
      description={isAdmin ? undefined : t("queue.emptyWait")}
      action={isAdmin ? <OpenStepLink /> : undefined}
      className="mb-3"
    />
  );
}
