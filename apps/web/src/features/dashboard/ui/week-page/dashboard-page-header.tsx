import type { WeeklyReportReadModel } from "@weeklyreport/shared";
import { Button } from "@weeklyreport/ui/components/ui/button";
import { Skeleton } from "@weeklyreport/ui/components/ui/sheet/skeleton";
import { Clock, ClockAlert } from "lucide-react";
import type { JSX } from "react";

import { useAppLocale, useTranslations } from "../../../../i18n/provider";
import { formatWeekLabel } from "../../../../shared/lib/format/format-date";
import { formatWeekRange } from "../../../../shared/lib/format/week-range";
import { WholeWords } from "../../../../shared/ui/layout/whole-words";
import type { LeadInfo } from "../../model/dashboard";
import { primaryAction } from "../../model/dashboard-leads";
import { reviewHref } from "../dashboard-source-slot/lead-queue-actions";
import { unbrokenName } from "./unbroken-name";

export interface DashboardPageHeaderProps {
  readonly organizationName: string;
  readonly weeklyReport: WeeklyReportReadModel | undefined;
  // The formatted time left and deadline moment, as the figures show them.
  readonly deadline: { readonly left: string; readonly moment: string } | undefined;
  readonly leads: readonly LeadInfo[] | undefined;
  readonly now: Date;
}

function useWeekTitle(weeklyReport: WeeklyReportReadModel | undefined, now: Date): string {
  const t = useTranslations("headDashboard");
  const locale = useAppLocale();
  if (weeklyReport === undefined) return t("header.title");
  const weekLabel =
    locale === "ru" ? formatWeekLabel(weeklyReport.periodStart, locale) : weeklyReport.weekLabel;
  const range = formatWeekRange(weeklyReport.periodStart, locale, now);
  if (!weekLabel) return range || t("header.title");
  return range ? t("header.weekTitle", { weekLabel, range }) : weekLabel;
}

type ShownDeadline = NonNullable<DashboardPageHeaderProps["deadline"]>;

function DueDeadline({
  deadline,
  passed,
}: {
  readonly deadline: ShownDeadline;
  readonly passed: boolean;
}) {
  const t = useTranslations("headDashboard");
  const Icon = passed ? ClockAlert : Clock;
  return (
    <span
      data-testid="dashboard-deadline"
      className={passed ? "text-[var(--color-destructive-emphasis)]" : undefined}
    >
      <Icon aria-hidden="true" className="mr-1.5 inline size-4 align-[-0.2em]" />
      <strong className={passed ? "font-semibold" : "font-semibold text-[var(--color-foreground)]"}>
        {passed ? t("header.deadlinePassed") : t("header.deadlineDue", { left: deadline.left })}
      </strong>
      : {deadline.moment}
    </span>
  );
}

function DeadlineLine({
  weeklyReport,
  deadline,
  now,
}: {
  readonly weeklyReport: WeeklyReportReadModel;
  readonly deadline: ShownDeadline;
  readonly now: Date;
}) {
  const t = useTranslations("headDashboard");
  const { periodStatus, deadline: due } = weeklyReport;
  if (periodStatus !== "open" && periodStatus !== "reopened") {
    return <span>{t("header.deadlineClosed")}</span>;
  }
  if (!due) return <span>{t("header.deadlineNone")}</span>;
  return <DueDeadline deadline={deadline} passed={due.getTime() <= now.getTime()} />;
}

function ReviewNext({
  weeklyReport,
  leads,
}: {
  readonly weeklyReport: WeeklyReportReadModel | undefined;
  readonly leads: readonly LeadInfo[] | undefined;
}) {
  const t = useTranslations("headDashboard");
  const next = leads?.find((lead) => primaryAction(lead) === "review");
  if (!next || !weeklyReport?.reportId) return null;
  return (
    <Button asChild size="touch" className="ml-auto rounded-[var(--radius)] max-md:w-full">
      <a href={reviewHref(weeklyReport.reportId, next.id)}>
        {t("header.review", { name: unbrokenName(next.name) })}
      </a>
    </Button>
  );
}

function LoadingWeekLine({ organizationName }: { readonly organizationName: string }): JSX.Element {
  const t = useTranslations("headDashboard");
  return (
    <div className="flex basis-full flex-wrap items-center gap-x-3.5 text-compact text-[var(--color-muted-foreground)]">
      <span>{organizationName}</span>
      <Skeleton aria-hidden="true" className="h-5 w-40 max-w-full" />
      <span className="sr-only">{t("header.loadingPeriod")}</span>
    </div>
  );
}

export function DashboardPageHeader({
  organizationName,
  weeklyReport,
  deadline,
  leads,
  now,
}: DashboardPageHeaderProps): JSX.Element {
  const title = useWeekTitle(weeklyReport, now);
  return (
    <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <h1 className="min-w-0 font-[family-name:var(--font-sans)] text-xl font-semibold tracking-tight text-[var(--color-foreground)] md:text-2xl">
        <WholeWords text={title} />
      </h1>
      <ReviewNext weeklyReport={weeklyReport} leads={leads} />
      {weeklyReport === undefined ? (
        <LoadingWeekLine organizationName={organizationName} />
      ) : (
        <p className="flex basis-full flex-wrap items-center gap-x-3.5 text-compact text-[var(--color-muted-foreground)]">
          <span>{organizationName}</span>
          {deadline ? (
            <DeadlineLine weeklyReport={weeklyReport} deadline={deadline} now={now} />
          ) : null}
        </p>
      )}
    </header>
  );
}
