"use client";

import type { PeriodStatus, PublicationReadiness } from "@weeklyreport/shared";
import { formatOrganizationDate, shortNameFromName } from "@weeklyreport/shared";
import { Fragment, type JSX } from "react";

import type { AppLocale } from "../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../i18n/provider";
import type { ReportPublication } from "./report-publication";

interface ReportHeaderStatusProps {
  readonly periodStatus: PeriodStatus;
  // A surface may name the live state more exactly, such as "Reopened".
  readonly liveLabel?: string | undefined;
  readonly archived: boolean;
  readonly submitted: number;
  readonly total: number;
  readonly publicationReadiness?: PublicationReadiness | undefined;
  readonly publication?: ReportPublication | undefined;
}

type HeadReportsTranslator = AppTranslator<"headReports">;

function publishedLabel(
  publication: ReportPublication | undefined,
  locale: AppLocale,
  t: HeadReportsTranslator,
): string {
  const label = t("shell.lifecyclePublished");
  if (!publication) return label;
  const { publishedAt, publishedByName, timeZone } = publication;
  const date = formatOrganizationDate(publishedAt, timeZone, locale);
  const details = publishedByName ? `${date}, ${shortNameFromName(publishedByName)}` : date;
  return `${label} ${details}`;
}

function readinessTotals(
  readiness: PublicationReadiness | undefined,
  t: HeadReportsTranslator,
): readonly string[] {
  return readiness
    ? [
        t("reportSummary.approved", { count: readiness.approved }),
        t("reportSummary.reopenRequests", { count: readiness.reopenRequests }),
      ]
    : [];
}

function lifecycleParts(
  { periodStatus, archived, liveLabel, publication }: ReportHeaderStatusProps,
  locale: AppLocale,
  t: HeadReportsTranslator,
): readonly string[] {
  if (!archived && periodStatus !== "published") return [liveLabel ?? t("shell.lifecycleLive")];
  const published = publishedLabel(publication, locale, t);
  if (!archived) return [published];
  return [t("shell.lifecycleArchived"), ...(publication ? [published] : [])];
}

// One phrase answers where the report stands: live and how ready, or who
// published it and when. Only the short counts refuse to wrap.
export function ReportHeaderStatus(props: ReportHeaderStatusProps): JSX.Element {
  const { periodStatus, archived, submitted, total, publicationReadiness } = props;
  const t = useTranslations("headReports");
  const locale = useAppLocale();
  const isLive = !archived && periodStatus !== "published";
  const counts = [
    t("reportSummary.submittedRatio", { submitted, total }),
    ...(isLive ? readinessTotals(publicationReadiness, t) : []),
  ];
  return (
    <span className="inline-block min-w-0 max-w-full rounded-[var(--radius)] bg-[var(--color-success)] px-2.5 py-1 text-xs font-semibold text-[var(--color-primary)] sm:rounded-[var(--radius-pill)]">
      <span>{lifecycleParts(props, locale, t).join(" · ")}</span>
      {counts.map((count) => (
        <Fragment key={count}>
          {" · "}
          <span className="whitespace-nowrap">{count}</span>
        </Fragment>
      ))}
      {isLive ? `. ${t("reportSummary.dataMayChange")}` : null}
    </span>
  );
}
