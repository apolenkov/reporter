import type { Role } from "@weeklyreport/shared";
import { type JSX, useContext } from "react";

import { useTranslations } from "../../../../i18n/provider";
import { SessionContext } from "../../../lib/auth/session-provider";
import {
  ADMIN_ROUTE,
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
        { href: REPORTS_ROUTE, label: t("states.history") },
      ]}
    />
  );
}

/** No open period: the Admin gets the way to open one, everybody else learns whom it depends on. */
export function NoPeriodState(): JSX.Element {
  const t = useTranslations("site");
  const role = useViewerRole();
  const history = { href: REPORTS_ROUTE, label: t("states.history") };
  return role === "admin" ? (
    <PageState
      title={t("states.noPeriodTitle")}
      description={t("states.noPeriodAdminBody")}
      links={[{ href: `${ADMIN_ROUTE}?tab=periods`, label: t("states.openPeriod") }, history]}
    />
  ) : (
    <PageState
      title={t("states.noPeriodTitle")}
      description={t("states.noPeriodBody")}
      links={[history]}
    />
  );
}
