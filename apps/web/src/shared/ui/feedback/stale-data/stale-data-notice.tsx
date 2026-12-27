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
  /** Without any loaded data: what did not load, unless the text beside already says it. */
  readonly missing?: string | undefined;
}

function QuietRetry({ retrying, onRetry }: Pick<StaleDataNoticeProps, "retrying" | "onRetry">) {
  const t = useTranslations("common");
  return (
    <Button type="button" variant="ghost" size="sm" busy={retrying} onClick={onRetry}>
      {t("actions.retry")}
    </Button>
  );
}

/** The eye gets the shorthand with its dot; the live region has to speak the failed
 * refresh itself, which color and a lone Retry button cannot carry. */
function StaleMoment({ moment }: { readonly moment: string }) {
  const t = useTranslations("common");
  return (
    <>
      <span className="sr-only">{t("staleData", { moment })}</span>
      <span aria-hidden="true">{t("staleDataShort", { moment })}</span>
    </>
  );
}

// One line for old and for missing data, so the retry button stays the same
// element, and keeps focus, when a repeat turns one into the other.
function StaleDataLine(
  props: Pick<StaleDataNoticeProps, "retrying" | "onRetry" | "missing"> & {
    readonly moment: string | undefined;
  },
) {
  const text = props.moment === undefined ? props.missing : <StaleMoment moment={props.moment} />;
  return (
    <span
      data-testid={props.moment === undefined ? "missing-data-line" : "stale-data-line"}
      className="inline-flex flex-wrap items-center gap-x-1 text-compact text-status-at-risk-fg"
    >
      {text === undefined ? null : <span role="status">{text}</span>}
      {text === undefined ? null : <span aria-hidden="true">·</span>}
      <QuietRetry retrying={props.retrying} onRetry={props.onRetry} />
    </span>
  );
}

/** A refresh failed, but the loaded data stays: says how old it is and offers to repeat. */
export function StaleDataNotice(props: StaleDataNoticeProps): JSX.Element {
  const { updatedAt, compact = false, ...line } = props;
  const t = useTranslations("common");
  const locale = useAppLocale();
  const timeZone = useOrganizationTimeZone();
  const moment = updatedAt === 0 ? undefined : formatRecentMoment(updatedAt, locale, { timeZone });
  if (compact || moment === undefined) {
    return <StaleDataLine moment={moment} {...line} />;
  }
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
        busy={line.retrying}
        replacesIcon
        onClick={line.onRetry}
      >
        {line.retrying ? null : <RefreshCw aria-hidden="true" />}
        {t("actions.retry")}
      </Button>
    </div>
  );
}
