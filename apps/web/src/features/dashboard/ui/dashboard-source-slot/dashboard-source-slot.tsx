import type { ReactElement } from "react";
import type { JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatClientErrorMessage } from "../../../../shared/lib/errors/client-error-reporting";
import {
  DashboardPanelIssue,
  type DashboardPanelKind,
  DashboardPanelLoading,
} from "../dashboard-panel-state";

export interface DashboardSourceState {
  readonly error: unknown;
  readonly isError: boolean;
  readonly retry: () => void;
  readonly stalled: boolean;
  /** When the data on screen was loaded, epoch milliseconds; 0 before the first load. */
  readonly updatedAt: number;
  readonly isFetching: boolean;
}

interface DashboardSourceSlotProps {
  readonly children: ReactElement | null;
  readonly kind: DashboardPanelKind;
  readonly ready: boolean;
  readonly source: DashboardSourceState;
  readonly title: string;
}

function sourceIssueDescription(
  source: DashboardSourceState,
  failedPrefix: string,
  stalledMessage: string,
  locale: AppLocale,
): string {
  return source.isError
    ? formatClientErrorMessage(failedPrefix, source.error, locale)
    : stalledMessage;
}

export function DashboardSourceSlot({
  children,
  kind,
  ready,
  source,
  title,
}: DashboardSourceSlotProps): JSX.Element | null {
  const t = useTranslations("headDashboard");
  const locale = useAppLocale();
  // Loaded data stays after a failed refresh; the page says so once, above the panels.
  if (ready) return children;
  if (source.isError || source.stalled) {
    return (
      <DashboardPanelIssue
        kind={kind}
        nested={kind === "blocked"}
        title={t("panels.unavailable", { title })}
        description={sourceIssueDescription(
          source,
          t("panels.requestFailed", { title }),
          t("panels.stalled", { title }),
          locale,
        )}
        onRetry={source.retry}
      />
    );
  }
  return <DashboardPanelLoading kind={kind} />;
}

export function DashboardActivityIssue({
  source,
}: {
  readonly source: DashboardSourceState;
}): JSX.Element | null {
  const t = useTranslations("headDashboard");
  const locale = useAppLocale();
  if (source.updatedAt > 0 || (!source.isError && !source.stalled)) return null;
  return (
    <DashboardPanelIssue
      kind="leads"
      testId="dashboard-activity-error"
      title={t("panels.activityUnavailable")}
      description={sourceIssueDescription(
        source,
        t("panels.activityRequestFailed"),
        t("panels.activityStalled"),
        locale,
      )}
      onRetry={source.retry}
    />
  );
}

export function DashboardReviewIssue({
  ready,
  source,
}: {
  readonly ready: boolean;
  readonly source: DashboardSourceState;
}): JSX.Element | null {
  const t = useTranslations("headDashboard");
  const locale = useAppLocale();
  if (ready) return null;
  if (!source.isError && !source.stalled) {
    return (
      <p role="status" className="text-sm text-[var(--color-muted-foreground)]">
        {t("panels.reviewLoading")}
      </p>
    );
  }
  return (
    <DashboardPanelIssue
      kind="leads"
      testId="dashboard-review-error"
      title={t("panels.reviewUnavailable")}
      description={sourceIssueDescription(
        source,
        t("panels.reviewRequestFailed"),
        t("panels.reviewStalled"),
        locale,
      )}
      onRetry={source.retry}
    />
  );
}
