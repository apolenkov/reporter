import { describe, expect, it } from "vitest";

import { makeWeeklyReportFixture } from "../../../../test-utils/report-section-fixtures";
import { mapWeeklyReport } from "./weekly-report";

const PRODUCT = "22222222-2222-4222-8222-222222222222";
const OWN_GROUP = "33333333-3333-4333-8333-333333333333";
const OTHER_GROUP = "44444444-4444-4444-8444-444444444444";

function portfolioLabel(
  sections: readonly { readonly groupId: string | null; readonly ownerGroupId: string | null }[],
  locale: "en" | "ru" = "en",
): string | undefined {
  return mapWeeklyReport(
    makeWeeklyReportFixture({
      portfolioOverview: [
        {
          productId: PRODUCT,
          productName: "Payments",
          worstStatus: "red",
          stageCount: 1,
          leadNames: ["Ильин Василий Петрович"],
          leadIds: ["66666666-6666-4666-8666-666666666666"],
        },
      ],
      leadSections: sections.map(({ groupId, ownerGroupId }) => ({
        groupId,
        projects: [
          { projectId: PRODUCT, projectName: "Payments", trafficLight: "red", ownerGroupId },
        ],
      })),
    }),
    locale,
  ).portfolio[0]?.statusLabel;
}

describe("mapWeeklyReport product of another group", () => {
  it("labels a product whose owner group reports nowhere in the delivered sections", () => {
    const sections = [{ groupId: OWN_GROUP, ownerGroupId: OTHER_GROUP }];

    expect(portfolioLabel(sections)).toBe("Blocked · Ильин В.П. · another group's product");
    expect(portfolioLabel(sections, "ru")).toBe(
      "Заблокировано · Ильин В.П. · продукт другой группы",
    );
  });

  it.each([
    ["the section's own group", [{ groupId: OWN_GROUP, ownerGroupId: OWN_GROUP }]],
    [
      "a group that reports on it as well",
      [
        { groupId: OWN_GROUP, ownerGroupId: OTHER_GROUP },
        { groupId: OTHER_GROUP, ownerGroupId: OTHER_GROUP },
      ],
    ],
    ["no known group", [{ groupId: OWN_GROUP, ownerGroupId: null }]],
  ])("adds no label to a product owned by %s", (_case, sections) => {
    expect(portfolioLabel(sections)).toBe("Blocked · Ильин В.П.");
  });
});
