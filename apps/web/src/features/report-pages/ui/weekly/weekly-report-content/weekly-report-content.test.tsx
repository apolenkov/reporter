// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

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
  leadOverviewRows: [],
  reviewModel: HEAD_REVIEW_MODEL,
  reportId: "report-1",
  accordion: {
    products: [],
    leadGroups: [],
    hasAnyContent: true,
    draftCount: 0,
  },
  reviewEnabled: false,
  canReviewAny: false,
  reviewMode: "read",
  onReviewModeChange: () => undefined,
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
    act(() => elsewhere.focus());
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
        accordion={{
          ...baseProps.accordion,
          leadGroups: [{ id: "ada", name: "Ada", products: [] }],
        }}
      />,
    );
    const sections = screen.getByRole("region", { name: "Report sections" });
    const button = screen.getByRole("button", { name: "All" });
    act(() => button.focus());
    rerender(<ReportContent {...baseProps} hasAnyContent={false} />);
    expect(sections).toHaveFocus();
  });
  it("keeps the Sections caption on a published report (no review toolbar)", () => {
    render(<ReportContent {...baseProps} />);

    expect(screen.getByText("Sections")).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Section filter" })).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Report mode" })).not.toBeInTheDocument();
  });

  it("keeps live region mounted before switching filter and populates text when switching to submittedOnly", () => {
    const { rerender } = render(
      <ReportContent
        {...baseProps}
        reviewEnabled
        submittedOnly={false}
        submissionFilter="all"
        accordion={{
          products: [],
          leadGroups: [],
          hasAnyContent: true,
          draftCount: 2,
        }}
      />,
    );

    const liveRegion = screen.getByRole("status");
    expect(liveRegion).toBeInTheDocument();
    expect(liveRegion).toHaveAttribute("aria-live", "polite");
    expect(liveRegion).toHaveTextContent("");

    rerender(
      <ReportContent
        {...baseProps}
        reviewEnabled
        submittedOnly={true}
        submissionFilter="submitted"
        accordion={{
          products: [],
          leadGroups: [],
          hasAnyContent: true,
          draftCount: 2,
        }}
      />,
    );

    expect(screen.getByRole("status")).toBe(liveRegion);
    expect(liveRegion).toHaveTextContent("2 sections in draft, hidden by the Submitted filter.");
  });

  it("keeps the two toolbar toggles in one non-wrapping row when review is enabled", () => {
    render(
      <ReportContent
        {...baseProps}
        reviewEnabled
        canReviewAny
        reviewModel={{
          ...HEAD_REVIEW_MODEL,
          context: {
            currentUserId: "head-1",
            isAdmin: false,
            onMutated: vi.fn(),
          },
        }}
      />,
    );

    const sectionFilter = screen.getByRole("group", { name: "Section filter" });
    const controlsRow = sectionFilter.parentElement;
    expect(controlsRow).toHaveClass("flex-nowrap");
    expect(controlsRow).toHaveClass("overflow-x-auto");
    expect(controlsRow).not.toHaveClass("flex-wrap");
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

    fireEvent.click(screen.getByRole("button", { name: "No updates: 2, submitted only" }));

    expect(screen.getByText("Quiet One")).toBeVisible();
    expect(screen.getByText("Quiet Two")).toBeVisible();
    expect(screen.getAllByRole("heading", { level: 3 })).toHaveLength(1);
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

  it("spaces product rows by 8 px in product and lead scopes", () => {
    const products = [
      makeReport({
        id: "calm",
        name: "Calm",
        currentWeek: [makeItem({ id: "i1", text: "Week work" })],
      }),
      makeReport({
        id: "other",
        name: "Other",
        currentWeek: [makeItem({ id: "i2", text: "Other work" })],
      }),
    ];
    const { container, rerender } = render(
      <ReportContent {...baseProps} accordion={{ ...baseProps.accordion, products }} />,
    );
    const productList = container.querySelector('[id="report-product-calm"]')?.parentElement;
    expect(productList).toHaveClass("space-y-2");
    expect(productList).not.toHaveClass("space-y-3");

    rerender(
      <ReportContent
        {...baseProps}
        scope="lead"
        accordion={{
          ...baseProps.accordion,
          products: [],
          leadGroups: [{ id: "ada", name: "Ada", products }],
        }}
      />,
    );
    expect(container.querySelector('[id="report-lead-ada"]')).toHaveClass("space-y-2");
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
    ["draft", "drafts included"],
    ["submitted", "submitted only"],
  ] as const)("says in the overview that a %s section counts as %s", (status, scope) => {
    render(
      <ReportContent
        {...baseProps}
        activitySections={[makeReportSectionFixture({ status })]}
        portfolio={[makePortfolioProduct({})]}
      />,
    );

    expect(screen.getByText(scope)).toBeInTheDocument();
  });

  it("counts drafts in the no-updates line under the Submitted filter", () => {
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
      screen.getByRole("button", { name: "No updates: 1, drafts included" }),
    ).toBeInTheDocument();
  });

  it("keeps the Portfolio Overview when sections have content", () => {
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
