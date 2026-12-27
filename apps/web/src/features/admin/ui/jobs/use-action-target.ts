import type { AdminActionLogEvent } from "@weeklyreport/shared";
import { useMemo } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatPeriodRangeWithYear } from "../../../../shared/lib/format/format-date";
import type { ActionPeriod } from "../../model/admin-types/admin-types";

const USER_ACTIONS = new Set([
  "admin.saveUser",
  "admin.deleteUser",
  "admin.deactivateUser",
  "admin.activateUser",
]);
const REPORT_ACTIONS = new Set([
  "period.publish",
  "period.reopen",
  "admin.deleteReport",
  "admin.archivePeriod",
  "admin.unarchivePeriod",
  "admin.updatePeriodManual",
  "reports.saveDraft",
  "reports.submit",
  "archive.archiveReport",
  "archive.unarchiveReport",
  "pdfExport.request",
]);

export function useActionTarget(
  userNames: ReadonlyMap<string, string> | undefined,
  periods: readonly ActionPeriod[] | undefined,
): (row: AdminActionLogEvent) => string | undefined {
  const t = useTranslations("adminOps");
  const locale = useAppLocale();
  const weeks = useMemo(
    () => periods && new Map(periods.map((period) => [period.id, period])),
    [periods],
  );
  function reportLabel(id: string) {
    if (!weeks) return undefined;
    const period = weeks.get(id);
    if (!period) return t("actionLog.reportUnavailable");
    const week = period.weekLabel?.trim();
    if (week) return week;
    return formatPeriodRangeWithYear(period.periodStart, period.periodEnd, locale);
  }
  function userLabel(id: string) {
    if (!userNames) return undefined;
    const name = userNames.get(id);
    return name ? t("actionLog.affectedUser", { name }) : t("actionLog.affectedUserUnknown");
  }
  return ({ targetId, procedure }) => {
    if (targetId === null) return undefined;
    if (USER_ACTIONS.has(procedure)) return userLabel(targetId);
    if (REPORT_ACTIONS.has(procedure)) return reportLabel(targetId);
    return undefined;
  };
}
