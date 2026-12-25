import { describe, expect, it } from "vitest";

import { makeWeeklyReportFixture } from "../../../../test-utils/report-section-fixtures";
import { mapWeeklyReport } from "./weekly-report";
import type { WeeklyPortfolioProduct } from "./weekly-report-types";

const PRODUCT = "22222222-2222-4222-8222-222222222222";
const OWN_GROUP = "33333333-3333-4333-8333-333333333333";
const OTHER_GROUP = "44444444-4444-4444-8444-444444444444";

function portfolioProduct(
  sections: readonly { readonly groupId: string | null; readonly ownerGroupId: string | null }[],
  locale: "en" | "ru" = "en",
): WeeklyPortfolioProduct | undefined {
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
  ).portfolio[0];
}

describe("mapWeeklyReport product of another group", () => {
  it("labels a product whose owner group reports nowhere in the delivered sections", () => {
    const sections = [{ groupId: OWN_GROUP, ownerGroupId: OTHER_GROUP }];

    expect(portfolioProduct(sections)).toMatchObject({
      statusLabel: "Blocked · Ильин В.П. · another group's product",
      ownerNote: "another group's product",
    });
    expect(portfolioProduct(sections, "ru")).toMatchObject({
      statusLabel: "Заблокировано · Ильин В.П. · продукт другой группы",
      ownerNote: "продукт другой группы",
    });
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
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("adds no label to a product owned by %s", (_case, sections) => {
    const product = portfolioProduct(sections);
    expect(product?.statusLabel).toBe("Blocked · Ильин В.П.");
    expect(product).not.toHaveProperty("ownerNote");
  });
});
