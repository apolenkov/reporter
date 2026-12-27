import type { SectionReviewView } from "@weeklyreport/shared";
import { expect, it } from "vitest";

import { makeReportSectionFixture } from "../../../../test-utils/report-section-fixtures";
import { leadReportNoticeFromSection } from "./nav-bar-model";

it("drops a removed return or one superseded by a newer approval", () => {
  const edited = makeReportSectionFixture({ version: 3 });
  const returned: SectionReviewView = {
    reviewerId: "head",
    verdict: "changes_requested",
    judgedVersion: 1,
    isCurrent: false,
    comment: "Clarify the outcome.",
    createdAt: new Date(),
  };
  const approved: SectionReviewView = {
    reviewerId: "reviewer",
    verdict: "approved",
    judgedVersion: 2,
    isCurrent: false,
    createdAt: new Date(),
  };
  expect(leadReportNoticeFromSection({ ...edited, reviews: [returned] })).toEqual({
    returnedCount: 1,
  });
  expect(leadReportNoticeFromSection({ ...edited, reviews: [] })).toBeNull();
  expect(leadReportNoticeFromSection({ ...edited, reviews: [approved, returned] })).toBeNull();
});
