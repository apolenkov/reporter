import { useQuery } from "@tanstack/react-query";
import type { Role } from "@weeklyreport/shared";
import { type JSX, useContext } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useOpenSetupStep } from "../../../hooks/query/use-open-setup-step";
import { useQueryErrorHandler } from "../../../hooks/query/use-query-error-handler";
import { SessionContext } from "../../../lib/auth/session-provider";
import { useTRPC } from "../../../lib/trpc/trpc-context";
import { SETUP_STEPS, setupStepHref } from "../../../model/setup-steps";
import {
  HEAD_REPORT_ROUTE,
  LEAD_REPORT_ROUTE,
  REPORTS_LATEST_ROUTE,
  REPORTS_ROUTE,
} from "../../navigation/nav-links/nav-links";
import { PageState } from "./page-state";

export const CURRENT_REPORT_ROUTE: Readonly<Record<Role, string>> = {
  lead: LEAD_REPORT_ROUTE,
  head: HEAD_REPORT_ROUTE,
  admin: HEAD_REPORT_ROUTE,
  viewer: REPORTS_LATEST_ROUTE,
};

const HISTORY_LABEL = "states.history";
const NO_PERIOD_TITLE = "states.noPeriodTitle";

function useViewerRole(): Role {
  return useContext(SessionContext)?.user?.role ?? "viewer";
}

/** A report link that leads nowhere: a wrong id, a removed report or a week that has not opened. */
export function ReportNotFoundState(): JSX.Element {
  const t = useTranslations("site");
  const role = useViewerRole();
  return (
    <PageState
      title={t("states.reportNotFoundTitle")}
      description={t("states.reportNotFoundBody")}
      links={[
        { href: CURRENT_REPORT_ROUTE[role], label: t("states.currentReport") },
        { href: REPORTS_ROUTE, label: t(HISTORY_LABEL) },
      ]}
    />
  );
}

function useHistoryLinks(hidden: boolean) {
  const t = useTranslations("site");
  return hidden ? [] : [{ href: REPORTS_ROUTE, label: t(HISTORY_LABEL) }];
}

interface NoPeriodProps {
  readonly hideHistory: boolean;
}

// The Admin is sent to the first step still open; the period is the last one.
function AdminNoPeriodState({ hideHistory }: NoPeriodProps): JSX.Element {
  const t = useTranslations("site");
  const common = useTranslations("common");
  const { step, isUnknown, retry } = useOpenSetupStep();
  const history = useHistoryLinks(hideHistory);
  if (isUnknown) {
    return (
      <PageState
        title={t(NO_PERIOD_TITLE)}
        links={history}
        {...(retry && { retry: { label: common("actions.retry"), onRetry: retry } })}
      />
    );
  }
  const next = step ?? "periods";
  const isLast = next === SETUP_STEPS.at(-1);
  const label = isLast ? t("states.openPeriod") : common(`setupSteps.${next}`);
  return (
    <PageState
      title={t(NO_PERIOD_TITLE)}
      description={t(isLast ? "states.noPeriodAdminBody" : "states.noPeriodSetupBody")}
      links={[{ href: setupStepHref(next), label }, ...history]}
    />
  );
}

const NO_PERIOD_BODY = {
  lead: "states.noPeriodBody",
  head: "states.noPeriodHeadBody",
  viewer: "states.noPeriodBody",
} as const;

function NoPeriodMessage({
  hideHistory,
  audience,
}: NoPeriodProps & { readonly audience: "lead" | "head" | "viewer" }) {
  const t = useTranslations("site");
  const links = useHistoryLinks(hideHistory);
  return (
    <PageState title={t(NO_PERIOD_TITLE)} description={t(NO_PERIOD_BODY[audience])} links={links} />
  );
}

function ManagedNoPeriodState({ admin }: { readonly admin: boolean }) {
  const trpc = useTRPC();
  const history = useQuery(trpc.reports.compiledHistory.queryOptions({ includeArchive: false }));
  useQueryErrorHandler(history, {
    event: "reports.compiled_history.load_failed",
    component: "NoPeriodState",
    procedure: "reports.compiledHistory",
  });
  // The history page can also open the archive, so an archive alone keeps the link.
  const empty = history.data?.entries.length === 0 && history.data.archiveCount === 0;
  const hideHistory = admin
    ? history.isSuccess && !history.isFetching && empty
    : (history.data === undefined && !history.isError) || empty;
  return admin ? (
    <AdminNoPeriodState hideHistory={hideHistory} />
  ) : (
    <NoPeriodMessage hideHistory={hideHistory} audience="head" />
  );
}

/** Only the head and admin need a history lookup when no period is open. */
export function NoPeriodState(): JSX.Element {
  const role = useViewerRole();
  if (role === "head" || role === "admin") return <ManagedNoPeriodState admin={role === "admin"} />;
  return <NoPeriodMessage hideHistory={false} audience={role} />;
}
