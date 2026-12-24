"use client";

import type { PeriodStatus, PublicationReadiness } from "@weeklyreport/shared";
import { formatOrganizationDate, shortNameFromName } from "@weeklyreport/shared";
import { Undo2 } from "lucide-react";
import Link from "next/link";
import { type JSX, useContext } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { REOPEN_BLOCK_ID } from "../../../../shared/lib/navigation/dashboard-view-state";
import { HEAD_DASHBOARD_ROUTE } from "../../../../shared/ui/navigation/nav-links/nav-links";
import type { ReportPublication } from "../report-summary/report-publication";

export interface ReportPageStatusProps {
  readonly periodStatus: PeriodStatus;
  readonly archived: boolean;
  readonly submitted: number;
  readonly total: number;
  readonly publicationReadiness?: PublicationReadiness | undefined;
  readonly publication?: ReportPublication | undefined;
}

function useLifecycleText({ periodStatus, archived, publication }: ReportPageStatusProps): string {
  const t = useTranslations("headReports");
  const locale = useAppLocale();
  if (!archived && periodStatus !== "published") {
    return t(periodStatus === "reopened" ? "page.stateReopened" : "page.stateLive");
  }
  const parts = archived ? [t("shell.lifecycleArchived")] : [];
  if (publication) {
    const { publishedAt, publishedByName, timeZone } = publication;
    const date = formatOrganizationDate(publishedAt, timeZone, locale);
    const who = publishedByName ? `, ${shortNameFromName(publishedByName)}` : "";
    parts.push(`${t("shell.lifecyclePublished")} ${date}${who}`);
  } else if (!archived) {
    parts.push(t("shell.lifecyclePublished"));
  }
  return parts.join(" · ");
}

function ReadinessCounts({ readiness }: { readonly readiness: PublicationReadiness }) {
  const t = useTranslations("headReports");
  const { approved, reopenRequests } = readiness;
  return (
    <>
      <span>
        <b className="font-semibold text-[var(--color-foreground)]">
          {t("page.approvedStart", { count: approved })}
        </b>{" "}
        {t("page.approvedEnd", { count: approved })}
      </span>
      {reopenRequests > 0 ? (
        <Link
          href={`${HEAD_DASHBOARD_ROUTE}#${REOPEN_BLOCK_ID}`}
          className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-status-in-progress-fg)] hover:underline max-md:min-h-[var(--touch-target-min)]"
        >
          <Undo2 aria-hidden="true" className="size-4 shrink-0" />
          {t("page.reopenRequests", { count: reopenRequests })}
        </Link>
      ) : null}
    </>
  );
}

/** Where the report stands: whose it is, its state, and how far the leads are. */
export function ReportPageStatus(props: ReportPageStatusProps): JSX.Element {
  const t = useTranslations("headReports");
  const organization = useContext(SessionContext)?.organization?.fullName;
  const lifecycle = useLifecycleText(props);
  const isLive = !props.archived && props.periodStatus !== "published";
  const { submitted, total } = props;
  return (
    <div
      data-testid="report-page-status"
      className="basis-full text-compact text-[var(--color-muted-foreground)]"
    >
      <p>
        {[t("shell.statusReport"), organization, lifecycle].filter(Boolean).join(" · ")}
        {isLive ? null : ` · ${t("reportSummary.submittedRatio", { submitted, total })}`}
      </p>
      {isLive ? (
        <p className="flex flex-col gap-x-3.5 md:flex-row md:flex-wrap">
          <span>
            <b className="font-semibold text-[var(--color-foreground)]">
              {t("page.sentStart", { submitted, total })}
            </b>{" "}
            {t("page.sentEnd", { total })}
          </span>
          {props.publicationReadiness ? (
            <ReadinessCounts readiness={props.publicationReadiness} />
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
