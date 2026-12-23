import type { Role } from "@weeklyreport/shared";
import { type JSX, useContext } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { useOpenSetupStep } from "../../../hooks/query/use-open-setup-step";
import { SessionContext } from "../../../lib/auth/session-provider";
import { SETUP_STEPS, setupStepHref } from "../../../model/setup-steps";
import {
  HEAD_REPORT_ROUTE,
  LEAD_REPORT_ROUTE,
  REPORTS_LATEST_ROUTE,
  REPORTS_ROUTE,
} from "../../navigation/nav-links/nav-links";
import { PageState } from "./page-state";

const CURRENT_REPORT_ROUTE: Readonly<Record<Role, string>> = {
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

interface NoPeriodStateProps {
  /** Heading level; a state nested in a page keeps the page's single h1. */
  readonly titleAs?: "h1" | "h2" | undefined;
}

// The Admin is sent to the first step still open; the period is the last one.
function AdminNoPeriodState({ titleAs }: NoPeriodStateProps): JSX.Element {
  const t = useTranslations("site");
  const core = useTranslations("adminCore");
  const common = useTranslations("common");
  const { step, isUnknown, retry } = useOpenSetupStep();
  const history = { href: REPORTS_ROUTE, label: t(HISTORY_LABEL) };
  if (isUnknown) {
    return (
      <PageState
        title={t(NO_PERIOD_TITLE)}
        titleAs={titleAs}
        links={[history]}
        {...(retry && { retry: { label: common("actions.retry"), onRetry: retry } })}
      />
    );
  }
  const next = step ?? "periods";
  const isLast = next === SETUP_STEPS.at(-1);
  const label = isLast ? t("states.openPeriod") : core(`setup.steps.${next}`);
  return (
    <PageState
      title={t(NO_PERIOD_TITLE)}
      titleAs={titleAs}
      description={t(isLast ? "states.noPeriodAdminBody" : "states.noPeriodSetupBody")}
      links={[{ href: setupStepHref(next), label }, history]}
    />
  );
}

/** No open period: the Admin gets the next step, everybody else learns whom it depends on. */
export function NoPeriodState({ titleAs }: NoPeriodStateProps): JSX.Element {
  const t = useTranslations("site");
  const role = useViewerRole();
  return role === "admin" ? (
    <AdminNoPeriodState titleAs={titleAs} />
  ) : (
    <PageState
      title={t(NO_PERIOD_TITLE)}
      titleAs={titleAs}
      description={t("states.noPeriodBody")}
      links={[{ href: REPORTS_ROUTE, label: t(HISTORY_LABEL) }]}
    />
  );
}
