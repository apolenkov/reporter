import {
  buildEscalationsFromReadSections,
  buildPortfolioProductsFromSnapshotSections,
  trafficLightToCanonical,
} from "@weeklyreport/shared";
import {
  STATUS_RULE_CASES,
  statusRuleProductId,
  statusRuleSection,
} from "@weeklyreport/shared/test-utils";
import { describe, expect, it } from "vitest";

import { expectDefined } from "../../../../test-utils/expect-defined";
import {
  mapWeeklyReport,
  mapWeeklyReportLeadGroups,
  projectReportHealthPulse,
  projectStatusOverview,
} from "../../../report-sections";
import { buildProductScopedSlides } from "../../../slides/model/product-scoped-slides";
import { buildSectionSlideModel } from "../../../slides/model/section-slide-model/section-slide-model";
import { mapWeeklyDashboardData } from "../../model/dashboard";
import { buildLeadInfos } from "../../model/dashboard-leads";
import { queueReport } from "../../model/dashboard-queue.fixtures";

// openspec: single-product-status. One data set, one answer on every screen.
const own = statusRuleSection();
const expected = STATUS_RULE_CASES.map(({ status, unbackedMark }, index) => ({
  id: statusRuleProductId(index),
  status: trafficLightToCanonical(status),
  mark: unbackedMark,
}));

const reportOf = (sections: readonly (typeof own)[]) => ({
  ...queueReport(sections),
  portfolioOverview: buildPortfolioProductsFromSnapshotSections(sections),
  escalations: buildEscalationsFromReadSections(sections),
});
const report = reportOf([own]);

type Answer = (typeof expected)[number];
const byId = (answers: readonly Answer[]) => answers.toSorted((a, b) => a.id.localeCompare(b.id));

const overviewOf = (section: typeof own) =>
  projectStatusOverview({
    current: {
      reportId: section.reportId,
      periodStart: new Date("2026-05-04"),
      periodEnd: new Date("2026-05-10"),
      section,
    },
    predecessor: { availability: "unavailable", reason: "no_predecessor" },
  });

const slideAnswer = (
  product: ReturnType<typeof buildSectionSlideModel>["productSlides"][number],
) => ({
  id: product.id,
  status: trafficLightToCanonical(product.status),
  mark: product.unbackedMark ?? null,
});

const reportAnswer = (product: {
  readonly id: string;
  readonly status: Answer["status"];
  readonly unbackedMark?: "red" | "yellow";
}): Answer => ({
  id: product.id,
  status: product.status,
  mark: product.unbackedMark ?? null,
});

describe("one product status on every screen", () => {
  it("lead overview", () => {
    const answers = overviewOf(own).units.map((unit) => ({
      id: unit.id,
      status: unit.status,
      mark: unit.unbackedMark ?? null,
    }));

    expect(byId(answers)).toEqual(expected);
  });

  it("slides by section and by product, down to the drawn cards", () => {
    const section = buildSectionSlideModel(own);

    expect(byId(section.productSlides.map(slideAnswer))).toEqual(expected);
    expect(
      byId(
        expectDefined(section.grid).products.map(({ id, status, unbackedMark }) => ({
          id,
          status: trafficLightToCanonical(status),
          mark: unbackedMark,
        })),
      ),
    ).toEqual(expected);
    expect(
      byId(
        buildProductScopedSlides([own]).flatMap((slide) => slide.productSlides.map(slideAnswer)),
      ),
    ).toEqual(expected);
  });

  it("a co-owner raises the status on slides and never on the lead's overview", () => {
    const foreignHealth = expected.map(({ id }) => ({
      projectId: id,
      stages: [{ status: "red" as const }, { status: "green" as const }],
    }));
    const slides = buildSectionSlideModel(own, { foreignHealth }).productSlides.map(slideAnswer);

    expect(byId(slides)).toEqual(
      expected.map((answer) => ({ ...answer, status: "blocked" as const })),
    );
    const calmer = expected.map(({ id }) => ({ projectId: id, stages: [] }));
    expect(
      byId(buildSectionSlideModel(own, { foreignHealth: calmer }).productSlides.map(slideAnswer)),
    ).toEqual(expected);
  });

  it("report and preview, by product and by lead", () => {
    const { products, portfolio } = mapWeeklyReport(report);

    expect(byId(products.map(reportAnswer))).toEqual(expected);
    expect(byId(portfolio.map(reportAnswer))).toEqual(expected);
    // The view by lead leaves out a product with neither records nor a mark.
    const byLead = mapWeeklyReportLeadGroups(report).flatMap((lead) =>
      lead.products.map(reportAnswer),
    );
    expect(byLead).toHaveLength(6);
    expect(expected).toEqual(expect.arrayContaining(byLead));
  });

  it("dashboard row of the lead", () => {
    const [lead] = buildLeadInfos({
      review: [
        {
          leadId: own.authorId,
          leadName: own.authorName,
          role: "lead",
          projectNames: [],
          status: "submitted",
          submittedAt: own.submittedAt,
        },
      ],
      weeklyReport: report,
      now: new Date("2026-05-08T12:00:00.000Z"),
    });

    expect(lead?.trafficLights.map(({ status }) => status)).toEqual(
      expected.flatMap(({ status }) => (status === "empty" ? [] : [status])),
    );
    expect(lead?.attentionLabel).toBe(
      "Blocked · Objects with a status but without a risk or blocker: 2",
    );
  });
});

describe("a mark without a risk in the totals", () => {
  it("has its own number and enters no count of problems", () => {
    const { kpi, blockedAtRisk } = mapWeeklyDashboardData({ weeklyReport: report });
    const listed = own.risks.map((risk) => risk.projectId);

    expect(blockedAtRisk.map(({ productId }) => productId).toSorted()).toEqual(listed.toSorted());
    expect(kpi.markedProductCount).toBe(2);
    expect(kpi.blockedCount + kpi.atRiskCount).toBe(listed.length);
    expect(projectReportHealthPulse(overviewOf(own).units, own)).toMatchObject({
      blocked: 2,
      atRisk: 1,
      // Readiness also excludes the default green mark without a complete risk.
      missing: 5,
      marked: 2,
      total: STATUS_RULE_CASES.length,
    });
  });
});

describe("a published week", () => {
  it("keeps the status it was published with and says that no risk explains it", () => {
    const frozen = { ...own, statusesFrozen: true };
    const slides = buildSectionSlideModel(frozen).productSlides;
    const products = mapWeeklyReport(reportOf([frozen])).products;

    expect(new Set(slides.map(({ status }) => status))).toEqual(new Set(["red"]));
    expect(new Set(products.map(({ status }) => status))).toEqual(new Set(["blocked"]));
    expect(new Set(overviewOf(frozen).units.map(({ status }) => status))).toEqual(
      new Set(["blocked"]),
    );
    // Only the two complete blocked risks explain a red status.
    expect(slides.filter(({ unbackedMark }) => unbackedMark === null)).toHaveLength(2);
  });
});
