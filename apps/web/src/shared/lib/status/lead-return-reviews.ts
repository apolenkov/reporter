import type { ReportSectionReadModel, SectionReviewView } from "@weeklyreport/shared";

type ReviewedSection = Pick<ReportSectionReadModel, "status" | "reviews">;

// Draft saves advance the section version, not the version the reviewer judged.
// Include approvals when finding the latest round so older requests stay hidden.
export function leadReturnReviews(section?: ReviewedSection | null): readonly SectionReviewView[] {
  if (section?.status !== "draft") return [];
  const latest = section.reviews.reduce(
    (version, review) => Math.max(version, review.judgedVersion),
    0,
  );
  return section.reviews.filter(
    (review) => review.judgedVersion === latest && review.verdict === "changes_requested",
  );
}
