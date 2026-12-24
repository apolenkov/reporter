import { Button } from "@weeklyreport/ui/components/ui/button";
import { RefreshCw } from "lucide-react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { useOrganizationTimeZone } from "../../../lib/auth/session-provider";
import { formatRecentMoment } from "../../../lib/format/format-date";

interface StaleDataNoticeProps {
  /** When the data on screen was loaded, epoch milliseconds. */
  readonly updatedAt: number;
  readonly retrying: boolean;
  readonly onRetry: () => void;
}

/** A refresh failed, but the loaded data stays: says how old it is and offers to repeat. */
export function StaleDataNotice({
  updatedAt,
  retrying,
  onRetry,
}: StaleDataNoticeProps): JSX.Element {
  const t = useTranslations("common");
  const locale = useAppLocale();
  const timeZone = useOrganizationTimeZone();
  return (
    <div
      data-testid="stale-data-notice"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-border bg-status-at-risk-bg px-4 py-2 text-sm text-status-at-risk-fg"
    >
      <p role="status">
        {t("staleData", { moment: formatRecentMoment(updatedAt, locale, { timeZone }) })}
      </p>
      <Button type="button" variant="outline" size="sm" busy={retrying} onClick={onRetry}>
        {retrying ? null : <RefreshCw aria-hidden="true" />}
        {t("actions.retry")}
      </Button>
    </div>
  );
}
