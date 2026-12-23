"use client";

import { formatOrganizationDate } from "@weeklyreport/shared";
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

function stateCopy(
  lifecycle: LeadReportLifecycle,
  locale: AppLocale,
  timeZone: string,
  t: AppTranslator<"leadHeader">,
): string {
  const date = lifecycle.date ? formatOrganizationDate(lifecycle.date, timeZone, locale) : null;
  if (lifecycle.kind === "published") {
    return date ? t("status.publishedOn", { date }) : t("status.published");
  }
  if (lifecycle.kind === "submitted") {
    return date ? t("status.submittedOn", { date }) : t("status.submitted");
  }
  return t("status.draft");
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
  const parts = [stateCopy(lifecycle, locale, viewModel.organizationTimeZone, t)];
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
