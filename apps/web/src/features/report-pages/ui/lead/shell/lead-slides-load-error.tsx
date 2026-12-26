import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { PageState } from "../../../../../shared/ui/feedback/page-state/page-state";
import { LEAD_REPORT_ROUTE } from "../../../../../shared/ui/navigation/nav-links/nav-links";

function reportHref(reportId: string | null | undefined): string {
  return reportId ? `${LEAD_REPORT_ROUTE}/${encodeURIComponent(reportId)}` : LEAD_REPORT_ROUTE;
}

/** Slides could not be loaded: offer retry and a way back to the report. */
export function LeadSlidesLoadError({
  reportId,
  isRetrying,
  onRetry,
}: {
  readonly reportId?: string | null | undefined;
  readonly isRetrying: boolean;
  readonly onRetry: () => void;
}): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <PageState
      title={t("page.slidesLoadErrorTitle")}
      description={t("page.slidesLoadErrorText")}
      retry={{
        label: t("page.retry"),
        pendingLabel: t("page.retrying"),
        retrying: isRetrying,
        onRetry,
      }}
      links={[{ href: reportHref(reportId), label: t("page.openReport") }]}
    />
  );
}
