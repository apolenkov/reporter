import type { ReportSectionReadModel } from "@weeklyreport/shared";
import type { JSX } from "react";

import { useAppLocale } from "../../../../../../i18n/provider";
import { leadReturnReviews } from "../../../../../../shared/lib/status/lead-return-reviews";
import { mapLeadReviewFeedback } from "../../../../../report-sections";
import { LeadReviewFeedback } from "../../../../../review";

export function LeadOverviewReviewFeedback({
  section,
  placement,
}: {
  readonly section: ReportSectionReadModel;
  readonly placement: "priority" | "support";
}): JSX.Element | null {
  const locale = useAppLocale();
  const changesRequested = leadReturnReviews(section).length > 0;
  if (changesRequested !== (placement === "priority")) return null;
  return <LeadReviewFeedback records={mapLeadReviewFeedback(section, locale)} section={section} />;
}
