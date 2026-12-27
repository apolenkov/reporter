import type { ReportSectionReadModel, SectionReviewView } from "@weeklyreport/shared";

type ReviewedSection = Pick<ReportSectionReadModel, "status" | "reviews">;

export function leadReturnReviews(section?: ReviewedSection | null): readonly SectionReviewView[] {
  if (section?.status !== "draft") return [];
  return section.reviews.filter(
    (review) =>
      review.verdict === "changes_requested" && (review.isReturnPending ?? review.isCurrent),
  );
}
