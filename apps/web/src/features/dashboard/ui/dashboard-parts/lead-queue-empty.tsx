import { EmptyState } from "@weeklyreport/ui/components/ui/data/states";
import { type JSX, useContext } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { OpenSetupStepLink } from "../../../../shared/ui/feedback/admin-states/open-setup-step-link";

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
      action={isAdmin ? <OpenSetupStepLink /> : undefined}
      className="mb-3"
    />
  );
}
