"use client";

import type { JSX } from "react";

import { useTranslations } from "../../../../../../i18n/provider";
import { WholeWords } from "../../../../../../shared/ui/layout/whole-words";
import { ReportBreadcrumb } from "../../../../../../shared/ui/report-shell/report-breadcrumb/report-breadcrumb";
import type { LeadFormLoadedViewModel } from "../../../../../report-sections";
import { LeadReportDeadlineLine } from "./lead-report-deadline";
import { deriveLeadReportLifecycle } from "./lead-report-status-line";

function DraftDeadline({
  viewModel,
  isSubmitted,
}: {
  readonly viewModel: LeadFormLoadedViewModel;
  readonly isSubmitted: boolean;
}) {
  const lifecycle = deriveLeadReportLifecycle(viewModel, isSubmitted);
  return lifecycle.kind === "draft" && viewModel.reportDeadline ? (
    <LeadReportDeadlineLine
      deadline={viewModel.reportDeadline}
      timeZone={viewModel.organizationTimeZone}
    />
  ) : null;
}

export function LeadReportTitleBlock({
  periodLabel,
  isReadOnly,
  viewModel,
  isSubmitted,
}: {
  readonly periodLabel?: string | undefined;
  readonly isReadOnly: boolean;
  readonly viewModel: LeadFormLoadedViewModel;
  readonly isSubmitted: boolean;
}): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <ReportBreadcrumb label={periodLabel ?? t("header.myReport")} />
      <h1
        tabIndex={-1}
        data-report-heading=""
        className="font-[family-name:var(--font-sans)] text-2xl font-semibold tracking-tight text-[var(--color-primary)] focus-visible:outline-none"
      >
        <WholeWords text={t("header.myReport")} />
      </h1>
      <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
        {isReadOnly ? t("header.subtitleReadOnly") : t("header.subtitleEditable")}
      </p>
      <DraftDeadline viewModel={viewModel} isSubmitted={isSubmitted} />
    </div>
  );
}
