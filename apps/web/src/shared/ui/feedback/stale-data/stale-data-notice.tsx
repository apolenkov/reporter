"use client";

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
  /** One short line beside the part that alone was not refreshed, instead of the page's block. */
  readonly compact?: boolean;
}

function StaleDataLine(
  props: Pick<StaleDataNoticeProps, "retrying" | "onRetry"> & { moment: string },
) {
  const t = useTranslations("common");
  return (
    <span
      data-testid="stale-data-line"
      className="inline-flex flex-wrap items-center gap-x-1 text-compact text-status-at-risk-fg"
    >
      {/* The eye gets the shorthand with its dot; the live region has to speak
          the failed refresh itself, which color and a lone Retry button cannot
          carry. */}
      <span role="status">
        <span className="sr-only">{t("staleData", { moment: props.moment })}</span>
        <span aria-hidden="true">{t("staleDataShort", { moment: props.moment })}</span>
      </span>
      <span aria-hidden="true">·</span>
      <Button type="button" variant="ghost" size="sm" busy={props.retrying} onClick={props.onRetry}>
        {t("actions.retry")}
      </Button>
    </span>
  );
}

/** A refresh failed, but the loaded data stays: says how old it is and offers to repeat. */
export function StaleDataNotice(props: StaleDataNoticeProps): JSX.Element {
  const { updatedAt, retrying, onRetry, compact = false } = props;
  const t = useTranslations("common");
  const locale = useAppLocale();
  const timeZone = useOrganizationTimeZone();
  const moment = formatRecentMoment(updatedAt, locale, { timeZone });
  if (compact) return <StaleDataLine moment={moment} retrying={retrying} onRetry={onRetry} />;
  return (
    <div
      data-testid="stale-data-notice"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-border bg-status-at-risk-bg px-4 py-2 text-sm text-status-at-risk-fg"
    >
      <p role="status">{t("staleData", { moment })}</p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        busy={retrying}
        replacesIcon
        onClick={onRetry}
      >
        {retrying ? null : <RefreshCw aria-hidden="true" />}
        {t("actions.retry")}
      </Button>
    </div>
  );
}
