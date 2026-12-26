"use client";

import { formatOrganizationDate, formatOrganizationMoment } from "@weeklyreport/shared";
import type { JSX } from "react";

import type { AppLocale } from "../../../../../../i18n/config";
import { type AppTranslator, useAppLocale, useTranslations } from "../../../../../../i18n/provider";
import type { LeadFormLoadedViewModel } from "../../../../../report-sections";

export interface LeadReportLifecycle {
  readonly kind: "draft" | "submitted" | "published";
  readonly date: Date | null;
}

export function deriveLeadReportLifecycle(
  viewModel: Pick<
    LeadFormLoadedViewModel,
    "reportStatus" | "reopened" | "publishedAt" | "submittedAt"
  >,
  isSubmitted: boolean,
): LeadReportLifecycle {
  if (viewModel.reportStatus === "published" && !viewModel.reopened) {
    return { kind: "published", date: viewModel.publishedAt };
  }
  if (isSubmitted) {
    return { kind: "submitted", date: viewModel.submittedAt };
  }
  return { kind: "draft", date: null };
}

const DATED_COPY = {
  published: { dated: "status.publishedOn", plain: "status.published" },
  submitted: { dated: "status.submittedOn", plain: "status.submitted" },
} as const;

function stateCopy(
  lifecycle: LeadReportLifecycle,
  format: { readonly locale: AppLocale; readonly timeZone: string },
  t: AppTranslator<"leadHeader">,
): string {
  if (lifecycle.kind === "draft") return t("status.draft");
  const formatter =
    lifecycle.kind === "submitted" ? formatOrganizationMoment : formatOrganizationDate;
  const date = lifecycle.date ? formatter(lifecycle.date, format.timeZone, format.locale) : null;
  const copy = DATED_COPY[lifecycle.kind];
  return date ? t(copy.dated, { date }) : t(copy.plain);
}

export function LeadReportStatusLine({
  viewModel,
  isSubmitted,
}: {
  readonly viewModel: LeadFormLoadedViewModel;
  readonly isSubmitted: boolean;
}): JSX.Element {
  const t = useTranslations("leadHeader");
  const locale = useAppLocale();
  const lifecycle = deriveLeadReportLifecycle(viewModel, isSubmitted);
  const parts = [stateCopy(lifecycle, { locale, timeZone: viewModel.organizationTimeZone }, t)];
  if (viewModel.hasPendingReopen) parts.push(t("status.reopenRequested"));
  const readOnly = viewModel.isReadOnly || isSubmitted;
  if (readOnly) parts.push(t("status.readOnly"));
  const reason = readOnly ? t("page.readOnlyNotice") : undefined;
  return (
    <p
      className="text-sm text-[var(--color-muted-foreground)]"
      data-testid="lead-report-status-line"
      title={reason}
    >
      {parts.join(" · ")}
      {reason ? <span className="sr-only">{reason}</span> : null}
    </p>
  );
}
