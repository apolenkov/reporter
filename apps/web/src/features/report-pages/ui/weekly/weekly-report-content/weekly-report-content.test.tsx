// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../../../i18n/provider";
import { makeReportSectionFixture } from "../../../../../test-utils/report-section-fixtures";
import type { WeeklyPortfolioProduct } from "../../../../report-sections";
import type { ReviewModel } from "../../../../review";
import { makeItem, makeReport } from "../../product/product-accordion.fixtures";
import { ReportContent, type ReportContentProps } from "./weekly-report-content";

// Head-shaped empty review model: mounts no reviewer affordances.
const HEAD_REVIEW_MODEL: ReviewModel = {
  context: undefined,
  groups: [],
  sections: [],
  isHeadOrAdmin: true,
};

function makePortfolioProduct(overrides: Partial<WeeklyPortfolioProduct>): WeeklyPortfolioProduct {
  return {
    id: "p1",
    initials: "PA",
    name: "Product Alpha",
    hasContent: true,
    status: "on-track",
    statusLabel: "On track",
    leads: "Alice",
    currentWeekCount: 1,
    nextWeekCount: 0,
    riskCount: 0,
    ...overrides,
  };
}

const baseProps: ReportContentProps = {
  hasAnyContent: true,
  submissionCount: 3,
  periodLabel: "Jun 8–14, 2026",
  scope: "product",
  activitySections: [],
  portfolio: [],
  reviewModel: HEAD_REVIEW_MODEL,
  reportId: "report-1",
  accordion: {
    products: [],
    leadGroups: [],
    hasAnyContent: true,
    draftCount: 0,
  },
  reviewEnabled: false,
  reviewMode: "read",
  submittedOnly: false,
  submissionFilter: "all",
  onFilterChange: () => undefined,
  focusedProductId: undefined,
  scrollTargetProductId: undefined,
  focusedLeadId: undefined,
  overviewNavigationEpochs: new Map(),
  defaultOpenContentSections: false,
  onNavigateOverview: () => undefined,
};

describe("ReportContent — Sections heading", () => {
  it("does not steal focus from outside the disappearing report body", () => {
    const { rerender } = render(
      <>
        <button type="button">Elsewhere</button>
        <ReportContent {...baseProps} reviewEnabled />
      </>,
    );
    const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
    act(() => {
      elsewhere.focus();
    });
    rerender(
      <>
        <button type="button">Elsewhere</button>
        <ReportContent {...baseProps} hasAnyContent={false} />
      </>,
    );
    expect(elsewhere).toHaveFocus();
  });
  it("recovers only lost section focus when the final author region disappears", () => {
    const { rerender } = render(
      <ReportContent
        {...baseProps}
        reviewEnabled
        submissionFilter="all"
        accordion={{
          ...baseProps.accordion,
          leadGroups: [{ id: "ada", name: "Ada", products: [] }],
        }}
      />,
    );
    const sections = screen.getByRole("region", { name: "Report sections" });
    const button = screen.getByRole("button", { name: "All sections" });
    expect(button.querySelector("[data-label]")).toHaveAttribute(
      "data-label",
      "Only submitted sections",
    );
    act(() => {
      button.focus();
    });
    rerender(<ReportContent {...baseProps} hasAnyContent={false} />);
    expect(sections).toHaveFocus();
  });
  it("offers no section filter or review mode on a published report", () => {
    render(<ReportContent {...baseProps} />);

    expect(
      screen.queryByRole("button", { name: "Only submitted sections" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Report mode" })).not.toBeInTheDocument();
  });
});

describe("ReportContent — product sections order and no-updates fold", () => {
  it("lists products with records and folds the rest of the portfolio into one line", () => {
    const products = [
      makeReport({
        id: "calm",
        name: "Calm",
        currentWeek: [makeItem({ id: "i1", text: "Week work" })],
      }),
    ];
    // The submitted-only filter narrows the products, never the portfolio.
    render(
      <ReportContent
        {...baseProps}
        reviewEnabled
        submittedOnly
        portfolio={[
          makePortfolioProduct({ id: "calm", name: "Calm" }),
          makePortfolioProduct({ id: "draft", name: "Draft Only" }),
          makePortfolioProduct({ id: "quiet1", name: "Quiet One", hasContent: false }),
          makePortfolioProduct({ id: "quiet2", name: "Quiet Two", hasContent: false }),
        ]}
        accordion={{ ...baseProps.accordion, products }}
      />,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "No records: 3, submitted only — Draft Only, Quiet One, Quiet Two",
      }),
    );

    expect(screen.getByText("Quiet One")).toBeVisible();
    expect(screen.getByText("Quiet Two")).toBeVisible();
    // Calm in the list, and the three quiet ones inside the opened group.
    expect(screen.getByText("Draft Only")).toBeVisible();
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(4);
  });

  it("gives the product essence line from its current-week work", () => {
    const products = [
      makeReport({
        id: "calm",
        name: "Calm",
        currentWeek: [makeItem({ id: "i1", text: "Delivered the import" })],
      }),
    ];
    render(<ReportContent {...baseProps} accordion={{ ...baseProps.accordion, products }} />);

    expect(screen.getByRole("button", { name: /Calm/ })).toHaveTextContent("Delivered the import");
  });

  it("renders directions after the products in product scope", () => {
    const products = [
      makeReport({
        id: "calm",
        name: "Calm",
        currentWeek: [makeItem({ id: "i1", text: "Delivered the import" })],
      }),
    ];
    const activitySection = makeReportSectionFixture({
      activities: [
        {
          activityId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          activityName: "Duty",
          status: "green",
          note: "Weekly note",
        },
      ],
    });
    const { container } = render(
      <ReportContent
        {...baseProps}
        activitySections={[activitySection]}
        accordion={{ ...baseProps.accordion, products }}
      />,
    );

    const product = container.querySelector('[id="report-product-calm"]');
    const directions = screen.getByTestId("activity-status-strip");
    expect(product).not.toBeNull();
    if (!product) throw new Error("Missing product section");
    expect(
      product.compareDocumentPosition(directions) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe("ReportContent — no-content empty state (C5019)", () => {
  // Read-model shape of a report whose sections have no content.
  const NO_CONTENT_PROPS: ReportContentProps = {
    ...baseProps,
    hasAnyContent: false,
    submissionCount: 3,
    accordion: {
      products: [],
      leadGroups: [],
      hasAnyContent: false,
      draftCount: 0,
    },
  };

  it("shows the no-content empty state when no section has content", () => {
    render(<ReportContent {...NO_CONTENT_PROPS} />);

    expect(screen.getByTestId("empty-report-state")).toBeInTheDocument();
    expect(screen.getByText("No report content for Jun 8–14, 2026")).toBeInTheDocument();
    expect(screen.queryByText("Portfolio Overview")).not.toBeInTheDocument();
  });

  it("announces unavailable targeted Review even when the report is empty", () => {
    render(
      <ReportContent
        {...NO_CONTENT_PROPS}
        reviewUnavailableNotice="Review is unavailable for this section."
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Review is unavailable for this section.");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it.each([
    ["draft", "statuses with drafts"],
    ["submitted", "statuses of submitted sections"],
  ] as const)("says in the list heading that a %s section counts as %s", (status, scope) => {
    render(
      <ReportContent
        {...baseProps}
        activitySections={[makeReportSectionFixture({ status })]}
        portfolio={[makePortfolioProduct({ hasContent: false })]}
      />,
    );

    expect(screen.getByText(new RegExp(`^${scope}`, "u"))).toBeInTheDocument();
  });

  it.each([
    ["draft", "drafts included"],
    ["submitted", "submitted only"],
  ] as const)("names the sections behind the reporters overview for %s", (status, scope) => {
    render(
      <ReportContent
        {...baseProps}
        scope="lead"
        activitySections={[makeReportSectionFixture({ status })]}
      />,
    );

    expect(screen.getByText(scope)).toBeInTheDocument();
  });

  it("names products without records under the Submitted filter", () => {
    render(
      <ReportContent
        {...baseProps}
        reviewEnabled
        submittedOnly
        submissionFilter="submitted"
        activitySections={[makeReportSectionFixture({ status: "draft" })]}
        portfolio={[makePortfolioProduct({ hasContent: false })]}
      />,
    );

    expect(
      screen.getByRole("button", { name: "No records: 1, drafts included — Product Alpha" }),
    ).toBeInTheDocument();
  });

  it("says nothing about drafts in lead scope when the filter shows submitted sections", () => {
    render(
      <ReportContent
        {...baseProps}
        scope="lead"
        reviewEnabled
        submittedOnly
        submissionFilter="submitted"
        activitySections={[
          makeReportSectionFixture({ status: "submitted" }),
          makeReportSectionFixture({ status: "draft" }),
        ]}
        accordion={{
          ...baseProps.accordion,
          leadGroups: [
            { id: "ada", name: "Ada", products: [makeReport({ id: "quiet", name: "Quiet" })] },
          ],
        }}
      />,
    );

    expect(screen.queryByText("drafts included")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "No records: 1, submitted only — Quiet" }),
    ).toBeInTheDocument();
  });

  it("shows no empty state when sections have content", () => {
    render(<ReportContent {...baseProps} />);

    expect(screen.queryByTestId("empty-report-state")).not.toBeInTheDocument();
  });
});

describe("ReportContent — a reporter section on paper", () => {
  const activity = (status: "green" | "red") =>
    makeReportSectionFixture({
      authorId: "ada",
      activities: [
        {
          activityId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
          activityName: "Incident duty",
          status,
          derivedStatus: status,
        },
      ],
      items: [],
      risks: [],
      decisions: [],
    });

  it.each([
    { name: "nothing at all", products: [], status: "green", marked: true },
    { name: "a product without records", products: [makeReport()], status: "green", marked: true },
    {
      name: "a product record",
      products: [makeReport({ currentWeek: [makeItem({ id: "c1" })] })],
      status: "green",
      marked: false,
    },
    { name: "an activity event", products: [], status: "red", marked: false },
  ] as const)("marks the section empty only without records and events: $name", (scenario) => {
    render(
      <ReportContent
        {...baseProps}
        scope="lead"
        activitySections={[activity(scenario.status)]}
        accordion={{
          ...baseProps.accordion,
          leadGroups: [{ id: "ada", name: "Ada", products: [...scenario.products] }],
        }}
      />,
    );
    const section = screen.getByRole("region", { name: "Ada" });
    expect(section.dataset.printEmpty).toBe(scenario.marked ? "true" : undefined);
  });
});

it.each([
  ["en", "submitted only", "drafts included"],
  ["ru", "без черновиков", "с учётом черновиков"],
] as const)("names the sections counted by directions in %s", (locale, submitted, all) => {
  const sections = (["submitted", "draft"] as const).map((status, index) =>
    makeReportSectionFixture({
      status,
      activities: [
        {
          activityId:
            index === 0
              ? "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
              : "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
          activityName: status,
          status: "green",
        },
      ],
    }),
  );
  const report = (submittedOnly: boolean) => (
    <I18nProvider initialLocale={locale}>
      <ReportContent
        {...baseProps}
        activitySections={sections}
        submittedOnly={submittedOnly}
        submissionFilter={submittedOnly ? "submitted" : "all"}
      />
    </I18nProvider>
  );
  const { rerender } = render(report(true));
  const strip = () => screen.getByTestId("activity-status-strip");
  expect(strip()).toHaveTextContent(submitted);
  expect(strip()).not.toHaveTextContent(all);
  rerender(report(false));
  expect(strip()).toHaveTextContent(all);
  expect(strip()).not.toHaveTextContent(submitted);
});

it("names the directions scope separately for each person", () => {
  const leadGroups = ["Ada", "Bob"].map((name) => ({ id: name, name, products: [] }));
  const activitySections = leadGroups.map(({ id }, index) =>
    makeReportSectionFixture({
      authorId: id,
      status: index === 0 ? "submitted" : "draft",
      activities: [{ activityId: id, activityName: id, status: "green" }],
    }),
  );
  render(
    <ReportContent
      {...baseProps}
      scope="lead"
      submissionFilter="all"
      activitySections={activitySections}
      accordion={{ ...baseProps.accordion, leadGroups }}
    />,
  );
  const strip = (name: string) =>
    within(screen.getByRole("region", { name })).getByTestId("activity-status-strip");
  expect(strip("Ada")).toHaveTextContent("submitted only");
  expect(strip("Ada")).not.toHaveTextContent("drafts included");
  expect(strip("Bob")).toHaveTextContent("drafts included");
  expect(strip("Bob")).not.toHaveTextContent("submitted only");
});

it.each(["product", "lead"] as const)("ignores drafts without directions in %s scope", (scope) => {
  const leadGroups = [{ id: "a", name: "Ada", products: [] }];
  const activitySections = [
    makeReportSectionFixture({
      authorId: "a",
      reportSectionId: "submitted",
      status: "submitted",
      activities: [{ activityId: "support", activityName: "Support", status: "green" }],
    }),
    makeReportSectionFixture({
      authorId: "a",
      reportSectionId: "draft",
      status: "draft",
      activities: [],
    }),
  ];
  render(
    <ReportContent
      {...baseProps}
      scope={scope}
      activitySections={activitySections}
      accordion={{ ...baseProps.accordion, leadGroups }}
    />,
  );
  const strip = screen.getByTestId("activity-status-strip");
  expect(strip).toHaveTextContent("submitted only");
  expect(strip).not.toHaveTextContent("drafts included");
});

it("labels products without records using only their own lead's reports", () => {
  const leadGroups = ["Ada", "Bob"].map((name) => ({
    id: name,
    name,
    products: [makeReport({ id: name, name: "Quiet" })],
  }));
  const activitySections = leadGroups.map(({ id }, index) =>
    makeReportSectionFixture({
      authorId: id,
      reportSectionId: id,
      status: index === 0 ? "submitted" : "draft",
    }),
  );
  render(
    <ReportContent
      {...baseProps}
      scope="lead"
      activitySections={activitySections}
      accordion={{ ...baseProps.accordion, leadGroups }}
    />,
  );
  const card = (name: string) => within(screen.getByRole("region", { name }));
  expect(card("Ada").getByRole("button", { name: /No records: 1, submitted only/u })).toBeVisible();
  expect(
    card("Bob").getByRole("button", { name: /No records: 1, drafts included/u }),
  ).toBeVisible();
});
