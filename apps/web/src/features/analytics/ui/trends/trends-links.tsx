"use client";

import type { CanonicalStatus } from "@weeklyreport/shared";
import Link from "next/link";
import type { JSX, ReactNode } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatPeriodRangeWithYear } from "../../../../shared/lib/format/format-date";
import { statusLabel } from "../../../../shared/lib/status/status-presentation";
import { SlideStatusBadge } from "../../../../shared/ui/feedback/slide-status-badge";

const LINK_CLASS =
  "inline-flex items-center max-md:min-h-[var(--touch-target-min)] rounded-[var(--radius-pill)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-ring)] focus-visible:ring-offset-1";

function reportHref(reportId: string): string {
  return `/reports/${encodeURIComponent(reportId)}`;
}

export function PeriodReportLink({
  periodStart,
  periodEnd,
  reportId,
  className = "",
}: {
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly reportId?: string | undefined;
  readonly className?: string;
}): JSX.Element {
  const locale = useAppLocale();
  const label = formatPeriodRangeWithYear(periodStart, periodEnd, locale);
  if (reportId === undefined || reportId.length === 0) {
    return <span className={className}>{label}</span>;
  }
  return (
    <Link href={reportHref(reportId)} className={`${LINK_CLASS} ${className}`}>
      {label}
    </Link>
  );
}

export function StatusReportLink({
  projectName,
  periodStart,
  periodEnd,
  reportId,
  status,
}: {
  readonly projectName: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly reportId?: string | undefined;
  readonly status: CanonicalStatus;
}): JSX.Element {
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  const tc = useTranslations("common");
  const badge = <SlideStatusBadge status={status} labelVariant="screen" />;
  if (reportId === undefined || reportId.length === 0) return badge;
  const label = t("trends.statusLinkLabel", {
    project: projectName,
    period: formatPeriodRangeWithYear(periodStart, periodEnd, locale),
    status: statusLabel(status, "screen", locale),
    action: tc("actions.open"),
  });
  return (
    <Link href={reportHref(reportId)} aria-label={label} className={LINK_CLASS}>
      {badge}
    </Link>
  );
}

interface CompactWeekLinkProps {
  readonly projectName: string;
  readonly periodStart: string;
  readonly periodEnd: string;
  readonly reportId?: string | undefined;
  readonly status: CanonicalStatus;
  readonly children: ReactNode;
  readonly className: string;
}

export function CompactWeekLink(props: CompactWeekLinkProps): JSX.Element {
  const { projectName, periodStart, periodEnd, reportId, status, children, className } = props;
  const locale = useAppLocale();
  const t = useTranslations("headDashboard");
  const tc = useTranslations("common");
  if (reportId === undefined || reportId.length === 0)
    return <div className={className}>{children}</div>;
  const label = t("trends.statusLinkLabel", {
    project: projectName,
    period: formatPeriodRangeWithYear(periodStart, periodEnd, locale),
    status: statusLabel(status, "screen", locale),
    action: tc("actions.open"),
  });
  return (
    <Link
      href={reportHref(reportId)}
      className={`min-h-(--touch-target-min) min-w-(--touch-target-min) rounded-sm focus-visible:ring-2 focus-visible:ring-ring ${className}`}
    >
      {children}
      <span className="sr-only">{label}</span>
    </Link>
  );
}
