import type { JSX } from "react";

import { useTranslations } from "../../../../../../../i18n/provider";
import { PageState } from "../../../../../../../shared/ui/feedback/page-state/page-state";
import { REPORTS_ROUTE } from "../../../../../../../shared/ui/navigation/nav-links/nav-links";

/**
 * Nothing is assigned for the week: the page shows the next step and the way to
 * the history, not empty sections or a draft status that saves nothing.
 */
export function UnassignedWeekState(): JSX.Element {
  const t = useTranslations("leadHeader");
  const tOverview = useTranslations("leadOverview");
  return (
    <PageState
      title={tOverview("ov.na")}
      description={tOverview("ov.nh")}
      links={[{ href: REPORTS_ROUTE, label: t("page.history") }]}
    />
  );
}
