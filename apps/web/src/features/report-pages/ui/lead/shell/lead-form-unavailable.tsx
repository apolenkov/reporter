import type { JSX } from "react";

import { useTranslations } from "../../../../../i18n/provider";
import { PageState } from "../../../../../shared/ui/feedback/page-state/page-state";
import { REPORTS_ROUTE } from "../../../../../shared/ui/navigation/nav-links/nav-links";

/** The week exists, but the reader has no section in it. */
export function LeadFormUnavailable(): JSX.Element {
  const t = useTranslations("leadHeader");
  return (
    <PageState
      title={t("page.formUnavailableTitle")}
      description={t("page.formUnavailableText")}
      links={[{ href: REPORTS_ROUTE, label: t("page.history") }]}
    />
  );
}
