// GridIcon is aria-hidden so "Portfolio Overview" is the sole accessible label.
import { fireEvent, render, screen } from "@testing-library/react";
import { weeklyReportReadModelSchema } from "@weeklyreport/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeWeeklyReportFixture } from "../../../../test-utils/report-section-fixtures";
import {
  mapWeeklyReport,
  mapWeeklyReportLeadGroups,
  mapWeeklyReportLeadOverview,
} from "../../model/weekly-report-groupers/weekly-report";
import type {
  LeadOverviewRow,
  WeeklyPortfolioProduct,
} from "../../model/weekly-report-groupers/weekly-report-types";
import { PortfolioOverviewTable } from "./portfolio-overview-table";

const NOOP_NAVIGATE = () => undefined;

function makeProduct(overrides?: Partial<WeeklyPortfolioProduct>): WeeklyPortfolioProduct {
  return {
    id: "p1",
    initials: "PA",
    name: "Product Alpha",
    hasContent: true,
    status: "on-track",
    statusLabel: "On track",
    leads: "Alice",
    currentWeekCount: 2,
    nextWeekCount: 1,
    riskCount: 0,
    ...overrides,
  };
}

function makeLeadRow(overrides?: Partial<LeadOverviewRow>): LeadOverviewRow {
  return {
    id: "L1",
    name: "Lead One",
    worstStatus: "on-track",
    markedProductIds: [],
    currentCount: 2,
    nextCount: 1,
    riskCount: 0,
    ...overrides,
  };
}

const ONE_PRODUCT = [makeProduct()];

function ancestorChain(node: HTMLElement | null): HTMLElement[] {
  return node === null ? [] : [node, ...ancestorChain(node.parentElement)];
}

describe("PortfolioOverviewTable — dense table of contents", () => {
  it("exposes the loaded overview geometry landmark and an h2 heading", () => {
    render(<PortfolioOverviewTable products={ONE_PRODUCT} onNavigate={NOOP_NAVIGATE} />);

    const heading = screen.getByRole("heading", { level: 2, name: "Portfolio Overview" });
    expect(heading.closest(".card-surface")).toHaveAttribute(
      "data-layout-key",
      "report-overview-band",
    );
  });

  it("GridIcon SVG has aria-hidden='true'", () => {
    const { container } = render(
      <PortfolioOverviewTable products={ONE_PRODUCT} onNavigate={NOOP_NAVIGATE} />,
    );
    const svgs = container.querySelectorAll("svg");
    expect(svgs.length).toBeGreaterThan(0);
    expect(svgs[0]).toHaveAttribute("aria-hidden", "true");
  });

  it("'Portfolio Overview' text is readable by screen reader without SVG announcement", () => {
    render(<PortfolioOverviewTable products={ONE_PRODUCT} onNavigate={NOOP_NAVIGATE} />);
    const heading = screen.getByRole("heading", { level: 2, name: "Portfolio Overview" });
    expect(heading).toBeInTheDocument();
    const ariaHiddenUpTheTree = ancestorChain(heading).map((node) =>
      node.getAttribute("aria-hidden"),
    );
    expect(ariaHiddenUpTheTree).not.toContain("true");
  });

  it("names the product and its status without repeating leads or counts", () => {
    render(
      <PortfolioOverviewTable
        products={[
          makeProduct({
            status: "blocked",
            currentWeekCount: 7,
            nextWeekCount: 4,
            riskCount: 3,
            leads: "Alice and Bob",
          }),
        ]}
        onNavigate={NOOP_NAVIGATE}
      />,
    );

    const link = screen.getByRole("button", { name: "Product Alpha Blocked" });
    expect(link).toBeVisible();
    expect(link).not.toHaveTextContent("Alice");
    expect(link).not.toHaveTextContent("7");
  });

  it("keeps the notes that only the overview can give", () => {
    render(
      <PortfolioOverviewTable
        products={[
          makeProduct({
            ownerNote: "another group's product",
            draftNote: "Submitted sections only: Blocked",
          }),
        ]}
        onNavigate={NOOP_NAVIGATE}
      />,
    );

    const link = screen.getByRole("button", { name: /^Product Alpha/u });
    expect(link).toHaveTextContent("another group's product");
    expect(link).toHaveTextContent("Submitted sections only: Blocked");
  });

  it("tells statuses apart by shape and by words, not by colour alone", () => {
    render(
      <PortfolioOverviewTable
        scope="lead"
        leads={[
          makeLeadRow({ id: "L1", name: "Иванова Анна Петровна", worstStatus: "blocked" }),
          makeLeadRow({ id: "L2", name: "Кузнецов Борис Сергеевич", worstStatus: "at-risk" }),
        ]}
        onNavigate={NOOP_NAVIGATE}
      />,
    );

    const icons = [
      screen.getByRole("button", { name: "Иванова А.П. Blocked" }),
      screen.getByRole("button", { name: "Кузнецов Б.С. At risk" }),
    ].map((link) => link.querySelector("svg"));
    expect(icons[0]).toHaveAttribute("aria-hidden", "true");
    expect(icons[0]?.innerHTML).not.toBe(icons[1]?.innerHTML);
  });

  it("does not repeat products without detailed content in the overview", () => {
    const onNavigate = vi.fn();
    render(
      <PortfolioOverviewTable
        products={[
          makeProduct(),
          makeProduct({ id: "p2", name: "Empty Product", hasContent: false }),
        ]}
        onNavigate={onNavigate}
      />,
    );

    expect(screen.queryByRole("button", { name: /Empty Product/u })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Product Alpha On track" })).toBeVisible();
  });

  it("renders no overview when no product or lead has a section to open", () => {
    const { container, rerender } = render(
      <PortfolioOverviewTable
        products={[makeProduct({ hasContent: false })]}
        onNavigate={NOOP_NAVIGATE}
      />,
    );
    expect(container).toBeEmptyDOMElement();

    rerender(<PortfolioOverviewTable scope="lead" leads={[]} onNavigate={NOOP_NAVIGATE} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the section-filter sentence only when the section filter exists", () => {
    const { rerender } = render(
      <PortfolioOverviewTable products={ONE_PRODUCT} onNavigate={NOOP_NAVIGATE} />,
    );
    expect(screen.queryByText(/regardless of the section filter/)).not.toBeInTheDocument();
    expect(screen.getByText("Products with records open detailed sections.")).toBeVisible();

    rerender(
      <PortfolioOverviewTable
        products={ONE_PRODUCT}
        showSectionFilter
        onNavigate={NOOP_NAVIGATE}
      />,
    );
    expect(
      screen.getByText(/Status for all reporters regardless of the section filter/),
    ).toBeVisible();
  });
});

describe("PortfolioOverviewTable — marks without a risk", () => {
  it("gives the total its own number without repeating a note on the link", () => {
    render(
      <PortfolioOverviewTable
        products={[makeProduct({ unbackedMark: "red" }), makeProduct({ id: "p2", name: "Beta" })]}
        onNavigate={NOOP_NAVIGATE}
      />,
    );

    expect(screen.getByRole("button", { name: "Product Alpha On track" })).not.toHaveTextContent(
      "Blocked status without a blocker",
    );
    expect(screen.getByText("Products with a status without a risk: 1")).toBeVisible();
  });

  it("counts a co-owned product once in the total by reporter", () => {
    render(
      <PortfolioOverviewTable
        scope="lead"
        leads={[
          makeLeadRow({ markedProductIds: ["p1", "p2"] }),
          makeLeadRow({ id: "lead-2", name: "Bob", markedProductIds: ["p2"] }),
        ]}
        onNavigate={NOOP_NAVIGATE}
      />,
    );

    expect(screen.getByText("Products with a status without a risk: 2")).toBeVisible();
  });
});

describe("PortfolioOverviewTable — scope-adaptive (by lead)", () => {
  afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it("renders lead links with a leads heading in lead scope, not product links", () => {
    render(
      <PortfolioOverviewTable
        scope="lead"
        leads={[
          makeLeadRow({
            id: "L1",
            name: "Иванова Анна Петровна",
            worstStatus: "blocked",
          }),
          makeLeadRow({
            id: "L2",
            name: "Кузнецов Борис Сергеевич",
            worstStatus: "on-track",
          }),
        ]}
        onNavigate={NOOP_NAVIGATE}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "Reporters Overview" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2 reporters")).toBeInTheDocument();
    expect(screen.getByText("Иванова А.П.")).toBeInTheDocument();
    expect(screen.getByText("Кузнецов Б.С.")).toBeInTheDocument();
    expect(screen.queryByText("Portfolio Overview")).toBeNull();
  });

  it("by-product scope still renders the product heading (unchanged)", () => {
    render(<PortfolioOverviewTable products={[makeProduct()]} onNavigate={NOOP_NAVIGATE} />);
    expect(
      screen.getByRole("heading", { level: 2, name: "Portfolio Overview" }),
    ).toBeInTheDocument();
    expect(screen.getByText("1 product")).toBeInTheDocument();
  });

  it("renders lead links in the order given (the mapper pre-sorts them)", () => {
    render(
      <PortfolioOverviewTable
        scope="lead"
        leads={[
          makeLeadRow({ id: "L1", name: "Зорина Зоя Ильинична" }),
          makeLeadRow({ id: "L2", name: "Андреев Амир Романович" }),
        ]}
        onNavigate={NOOP_NAVIGATE}
      />,
    );
    const names = screen.getAllByRole("button").map((button) => button.textContent);
    expect(names).toEqual([
      expect.stringMatching(/^Зорина З\.И\./u),
      expect.stringMatching(/^Андреев А\.Р\./u),
    ]);
  });

  it("a lead link click lifts the lead id to the report surface, never poking the DOM", () => {
    const onNavigate = vi.fn();
    const section = document.createElement("section");
    section.id = "report-lead-L1";
    section.tabIndex = -1;
    document.body.append(section);
    const scrollSpy = vi.fn();
    section.scrollIntoView = scrollSpy;

    render(
      <PortfolioOverviewTable
        scope="lead"
        leads={[makeLeadRow({ id: "L1", name: "Иванова Анна Петровна" })]}
        onNavigate={onNavigate}
      />,
    );

    fireEvent.click(screen.getByText("Иванова А.П."));
    expect(onNavigate).toHaveBeenCalledWith("L1");
    expect(scrollSpy).not.toHaveBeenCalled();
  });

  it("a product link click lifts the product id to the report surface", () => {
    const onNavigate = vi.fn();
    render(
      <PortfolioOverviewTable
        products={[makeProduct({ id: "p1" })]}
        mountedProductIds={new Set(["p1"])}
        onNavigate={onNavigate}
      />,
    );

    const link = screen.getByRole("button", { name: /Product Alpha/u });
    expect(link).toHaveAttribute("aria-controls", "report-product-p1");
    fireEvent.click(link);
    expect(onNavigate).toHaveBeenCalledWith("p1");
  });

  it("keeps a decision-only mapped product enabled and navigable", () => {
    const projectId = "10000000-0000-4000-8000-000000000004";
    const authorId = "10000000-0000-4000-8000-000000000003";
    const projected = mapWeeklyReport(
      makeWeeklyReportFixture({
        portfolioOverview: [
          {
            productId: projectId,
            productName: "Payments",
            worstStatus: "green",
            stageCount: 1,
            leadNames: ["Test Lead"],
            leadIds: [authorId],
          },
        ],
        leadSections: [
          {
            authorId,
            projects: [
              {
                projectId,
                projectName: "Payments",
                trafficLight: "green",
                ownedStages: [
                  {
                    stageId: "stage-planning",
                    stageName: "Planning",
                    sortOrder: 0,
                    status: "green",
                  },
                ],
                stageSet: [
                  {
                    stageId: "stage-planning",
                    stageName: "Planning",
                    sortOrder: 0,
                  },
                ],
              },
            ],
            decisions: [
              {
                id: "decision-1",
                productId: projectId,
                text: "Approve fallback",
                owner: "Test Lead",
                impact: "Keep payments live",
                stageNames: ["Planning"],
              },
            ],
          },
        ],
      }),
    );
    expect(projected.products[0]?.decisions.map((decision) => decision.text)).toEqual([
      "Approve fallback",
    ]);
    const onNavigate = vi.fn();
    render(
      <PortfolioOverviewTable
        products={projected.portfolio}
        mountedProductIds={new Set([projectId])}
        onNavigate={onNavigate}
      />,
    );

    const link = screen.getByRole("button", { name: /Payments/u });
    expect(link).toBeEnabled();
    expect(link).toHaveAttribute("aria-controls", `report-product-${projectId}`);
    fireEvent.click(link);
    expect(onNavigate).toHaveBeenCalledWith(projectId);
  });

  it("omits aria-controls until the product details target is mounted", () => {
    const onNavigate = vi.fn();
    render(
      <PortfolioOverviewTable
        products={[makeProduct({ id: "p1" })]}
        mountedProductIds={new Set()}
        onNavigate={onNavigate}
      />,
    );

    const link = screen.getByRole("button", { name: /Product Alpha/u });
    expect(link).not.toHaveAttribute("aria-controls");
    fireEvent.click(link);
    expect(onNavigate).toHaveBeenCalledWith("p1");
  });
});

describe("PortfolioOverviewTable jump affordance", () => {
  it("shows the arrow affordance without hover", () => {
    render(
      <PortfolioOverviewTable
        products={[makeProduct({ id: "p1" })]}
        mountedProductIds={new Set(["p1"])}
        onNavigate={NOOP_NAVIGATE}
      />,
    );

    const arrow = screen
      .getByRole("button", { name: /Product Alpha/u })
      .querySelector("[aria-hidden='true'][data-print-hide='true']");
    expect(arrow).not.toBeNull();
    expect(arrow).toHaveTextContent("↓");
  });
});

describe("PortfolioOverviewTable — native button content", () => {
  const projectId = "10000000-0000-4000-8000-000000000004";
  const authorId = "10000000-0000-4000-8000-000000000003";

  function acceptedReport(hasContent: boolean) {
    return weeklyReportReadModelSchema.parse(
      makeWeeklyReportFixture({
        portfolioOverview: [
          {
            productId: projectId,
            productName: "Product Alpha",
            worstStatus: "green",
            stageCount: 1,
            leadNames: ["Test Lead"],
            leadIds: [authorId],
          },
        ],
        leadSections: [
          {
            authorId,
            projects: [
              {
                projectId,
                projectName: "Product Alpha",
                trafficLight: "green",
              },
            ],
            decisions: hasContent
              ? [
                  {
                    id: "10000000-0000-4000-8000-000000000006",
                    productId: projectId,
                    text: "Approve fallback",
                    owner: "Test Lead",
                    impact: "Keep delivery available",
                    stageNames: ["Planning"],
                  },
                ]
              : [],
          },
        ],
      }),
    );
  }

  it.each(["product", "lead"] as const)(
    "keeps flow div elements outside the %s navigation button from an accepted report",
    (scope) => {
      const report = acceptedReport(true);
      const onNavigate = vi.fn();
      if (scope === "product") {
        render(
          <PortfolioOverviewTable
            products={mapWeeklyReport(report).portfolio}
            mountedProductIds={new Set([projectId])}
            onNavigate={onNavigate}
          />,
        );
      } else {
        render(
          <PortfolioOverviewTable
            scope="lead"
            leads={mapWeeklyReportLeadOverview(mapWeeklyReportLeadGroups(report))}
            onNavigate={onNavigate}
          />,
        );
      }
      const link = screen.getByRole("button", {
        name: scope === "product" ? /Product Alpha/u : /Test/u,
      });
      expect(link.querySelector("div")).toBeNull();
      expect(link).toBeEnabled();
      fireEvent.click(link);
      expect(onNavigate).toHaveBeenCalledWith(scope === "product" ? projectId : authorId);
    },
  );

  it("keeps an accepted empty product out of the overview links", () => {
    const onNavigate = vi.fn();
    render(
      <PortfolioOverviewTable
        products={mapWeeklyReport(acceptedReport(false)).portfolio}
        onNavigate={onNavigate}
      />,
    );
    expect(screen.queryByRole("button", { name: /Product Alpha/u })).not.toBeInTheDocument();
  });
});

describe("PortfolioOverviewTable — browser print", () => {
  it("marks content links for print and omits empty products", () => {
    render(
      <PortfolioOverviewTable
        products={[
          makeProduct({ id: "p1" }),
          makeProduct({ id: "p2", name: "Empty Product", hasContent: false }),
        ]}
        onNavigate={NOOP_NAVIGATE}
      />,
    );

    const filled = screen.getByRole("button", { name: /Product Alpha/u });
    expect(filled).toHaveAttribute("data-print-content", "true");
    expect(filled).toHaveAttribute("data-print-card", "true");
    expect(filled).not.toHaveAttribute("data-print-empty");
    expect(screen.queryByRole("button", { name: /Empty Product/u })).not.toBeInTheDocument();
  });
});
