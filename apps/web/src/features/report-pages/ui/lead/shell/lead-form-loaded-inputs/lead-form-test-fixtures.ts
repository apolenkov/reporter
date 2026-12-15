import type { ReportSectionFixture } from "../../../../../../test-utils/report-section-fixtures";
import { makeReportSectionFixture } from "../../../../../../test-utils/report-section-fixtures";

function makeLeadFormSectionFixtureImpl(overrides: ReportSectionFixture = {}) {
  return makeReportSectionFixture({
    authorName: "Test Lead",
    authorRole: "lead",
    status: "draft",
    submittedAt: null,
    ...overrides,
  });
}
export function makeLeadFormSectionFixture(
  ...args: Parameters<typeof makeLeadFormSectionFixtureImpl>
): ReturnType<typeof makeLeadFormSectionFixtureImpl> {
  return makeLeadFormSectionFixtureImpl(...args);
}
