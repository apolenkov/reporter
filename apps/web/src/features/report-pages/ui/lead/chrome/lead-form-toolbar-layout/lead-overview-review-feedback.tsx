import type { ReportSectionReadModel } from "@weeklyreport/shared";
import type { JSX } from "react";

import { mapLeadReviewFeedback } from "../../../../../report-sections";
import { LeadReviewFeedback } from "../../../../../review";

export function LeadOverviewReviewFeedback({
  section,
  placement,
}: {
  readonly section: ReportSectionReadModel;
  readonly placement: "priority" | "support";
}): JSX.Element | null {
  const changesRequested = section.reviews.some(
    (review) => review.isCurrent && review.verdict === "changes_requested",
  );
  if (changesRequested !== (placement === "priority")) return null;
  return <LeadReviewFeedback records={mapLeadReviewFeedback(section)} reviews={section.reviews} />;
}
