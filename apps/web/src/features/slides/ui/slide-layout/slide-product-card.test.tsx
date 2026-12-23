import { render as rtlRender, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../../../i18n/provider";
import { SdlcTooltipProvider } from "../../../../shared/ui/feedback/sdlc-tooltip";
import { expectDefined } from "../../../../test-utils/expect-defined";
import { makeReportSectionFixture } from "../../../../test-utils/report-section-fixtures";
import {
  buildSlideGridModel,
  type GridAuthor,
} from "../../model/slide-grid-authors/slide-grid-model";
import type { GridProductCard } from "../../model/slide-grid-authors/slide-grid-products";
import { SlideProductCard } from "../slide-article-grid/slide-article-grid";

const authorsById = new Map<string, GridAuthor>();

function render(ui: ReactElement) {
  return rtlRender(ui, { wrapper: SdlcTooltipProvider });
}

const STATUS_CASES = [
  {
    status: "green",
    label: "On Track",
    stripe: "border-l-[var(--color-chip-on-track-border)]",
  },
  {
    status: "yellow",
    label: "At Risk",
    stripe: "border-l-[var(--color-status-dot-at-risk)]",
  },
  {
    status: "red",
    label: "Blocked",
    stripe: "border-l-[var(--color-destructive)]",
  },
] as const;

function productCard(status: GridProductCard["status"], name: string): GridProductCard {
  return {
    id: name,
    name,
    status,
    unbackedMark: null,
    noData: false,
    subsections: [],
  };
}

describe("SlideProductCard status presentation", () => {
  it.each([
    { linkedProducts: [], label: null },
    {
      linkedProducts: [{ productId: "p1", productName: "Alpha" }],
      label: "Linked products: Alpha",
    },
    {
      linkedProducts: [
        { productId: "p1", productName: "Alpha" },
        { productId: "p2", productName: "Beta" },
      ],
      label: "Linked products: Alpha, Beta",
    },
  ])(
    "retains Activity product labels on its Product or Shared card: $label",
    ({ linkedProducts, label }) => {
      const grid = buildSlideGridModel({
        section: makeReportSectionFixture({
          projects: [
            { projectId: "p1", projectName: "Alpha", trafficLight: "green" },
            { projectId: "p2", projectName: "Beta", trafficLight: "green" },
          ],
          activities: [
            {
              activityId: "activity-1",
              activityName: "Operations",
              status: "green",
              linkedProducts,
            },
          ],
        }),
      });
      const card = expectDefined(
        grid.products.find((product) =>
          product.subsections.some((subsection) => subsection.id === "activity-1"),
        ),
      );
      render(<SlideProductCard card={card} authorsById={authorsById} />);
      expect(screen.getByText("Operations")).toBeInTheDocument();
      expect(card.id).toBe(linkedProducts.length === 1 ? "p1" : "cross-product");
      if (label) expect(screen.getByText(label)).toBeInTheDocument();
      else expect(screen.queryByText(/Linked products:/)).not.toBeInTheDocument();
    },
  );

  it.each(STATUS_CASES)(
    "exposes $label as the accessible mark and names the card with it",
    ({ status, label, stripe }) => {
      const name = "Core Product";
      render(<SlideProductCard card={productCard(status, name)} authorsById={authorsById} />);

      expect(screen.getByRole("img", { name: label })).toBeInTheDocument();
      expect(screen.getByRole("heading")).toHaveAccessibleName(`${label} ${name}`);
      expect(screen.getByTestId("slide-product-card")).toHaveClass(stripe);
    },
  );

  // A role="img" mark with aria-label already owns the accessible name; a
  // second hidden copy of the same label is a mechanism AT can read twice.
  it.each(STATUS_CASES)(
    "names the $label mark once, without a hidden duplicate",
    ({ status, label }) => {
      render(
        <SlideProductCard card={productCard(status, "Core Product")} authorsById={authorsById} />,
      );

      const mark = screen.getByRole("img", { name: label });
      expect(mark).toHaveAttribute("aria-label", label);
      expect(mark.textContent).toBe("");
      expect(screen.queryByText(label)).toBeNull();
    },
  );

  it("collapses a product whose only activity has no status or records, and omits empty Shared", () => {
    const grid = buildSlideGridModel({
      section: makeReportSectionFixture({
        projects: [{ projectId: "p1", projectName: "Alpha", trafficLight: null }],
        activities: [
          {
            activityId: "linked",
            activityName: "Linked empty",
            status: null,
            derivedStatus: null,
            linkedProducts: [{ productId: "p1", productName: "Alpha" }],
          },
          {
            activityId: "shared",
            activityName: "Shared empty",
            status: null,
            derivedStatus: null,
            linkedProducts: [],
          },
        ],
      }),
    });
    expect(grid.products.map(({ id }) => id)).toEqual(["p1"]);
    const card = expectDefined(grid.products[0]);
    render(<SlideProductCard card={card} authorsById={authorsById} />);
    expect(screen.getByTestId("slide-product-empty")).toHaveTextContent("Alpha");
    expect(screen.getByText("no status for this period")).toBeInTheDocument();
    expect(screen.queryByText("Linked empty")).not.toBeInTheDocument();
  });

  it.each([
    { status: "yellow" as const, derivedStatus: null, withRecord: false },
    { status: null, derivedStatus: "yellow" as const, withRecord: false },
    { status: null, derivedStatus: null, withRecord: true },
  ])(
    "retains activity status or records: $status/$derivedStatus/$withRecord",
    ({ status, derivedStatus, withRecord }) => {
      const grid = buildSlideGridModel({
        section: makeReportSectionFixture({
          projects: [{ projectId: "p1", projectName: "Alpha", trafficLight: null }],
          activities: [
            {
              activityId: "activity-1",
              activityName: "Operations",
              status,
              derivedStatus,
              linkedProducts: [{ productId: "p1", productName: "Alpha" }],
            },
          ],
          items: withRecord
            ? [
                {
                  projectId: null,
                  activityId: "activity-1",
                  type: "current",
                  text: "Activity update",
                  tag: "",
                  carriedOver: false,
                  workflowStatus: "in_progress",
                },
              ]
            : [],
        }),
      });
      const card = expectDefined(grid.products[0]);
      render(<SlideProductCard card={card} authorsById={authorsById} />);
      expect(screen.getByTestId("slide-product-card")).toBeInTheDocument();
      expect(screen.getByText("Operations")).toBeInTheDocument();
      expect(screen.queryByText("no status for this period")).not.toBeInTheDocument();
      if (withRecord) expect(screen.getByText("Activity update")).toBeInTheDocument();
    },
  );

  it("keeps the compact label hidden and preserves the full product title", () => {
    const name = "Customer Insights and Reporting Platform";
    render(<SlideProductCard card={productCard("green", name)} authorsById={authorsById} />);

    // The status label is the mark's accessible name only: no visible status
    // word sits beside the product name.
    expect(screen.getByRole("img", { name: "On Track" })).toBeInTheDocument();
    expect(screen.queryByText("On Track")).toBeNull();
    const title = screen.getByText(name);
    expect(title).toHaveTextContent(name);
    expect(title).not.toHaveClass("truncate");
  });

  it("keeps the no-status product collapsed without an icon or stripe", () => {
    render(
      <SlideProductCard
        card={{ ...productCard(null, "Data Portal"), noData: true }}
        authorsById={authorsById}
      />,
    );

    const row = screen.getByTestId("slide-product-empty");
    expect(row).toHaveTextContent("Data Portal");
    expect(row).toHaveTextContent("no status for this period");
    expect(row).not.toHaveClass("border-l-4");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.queryByTestId("slide-product-card")).not.toBeInTheDocument();
  });

  it("renders the effective Activity title and description together", () => {
    const grid = buildSlideGridModel({
      section: makeReportSectionFixture({
        projects: [{ projectId: "p1", projectName: "Alpha", trafficLight: "green" }],
        activities: [
          {
            activityId: "activity-1",
            activityName: "Operations",
            titleOverride: "Weekly operations",
            note: "Coverage remains staffed",
            status: "green",
            linkedProducts: [{ productId: "p1", productName: "Alpha" }],
          },
        ],
      }),
    });
    const card = expectDefined(grid.products.find((product) => product.id === "p1"));
    render(<SlideProductCard card={card} authorsById={authorsById} />);
    expect(screen.getByText("Weekly operations")).toBeInTheDocument();
    expect(screen.getByText("Coverage remains staffed")).toBeInTheDocument();
  });
  it("says under the product name that its red mark has no blocker", () => {
    render(
      <SlideProductCard
        card={{ ...productCard("green", "Alpha"), unbackedMark: "red" }}
        authorsById={new Map()}
      />,
    );
    expect(screen.getByText("Blocked status without a blocker")).toBeVisible();
  });
  it("collapses an empty cell to one labelled dash line on phones", () => {
    const card: GridProductCard = {
      id: "p1",
      name: "Alpha",
      status: "green",
      unbackedMark: null,
      noData: false,
      subsections: [
        {
          kind: "product-level",
          id: "p1-product",
          name: "Product-level",
          note: null,
          linkedProducts: [],
          status: null,
          showStages: false,
          columns: {
            current: [
              {
                id: "row-1",
                text: "Shipped the release",
                authorId: "a1",
                tone: "neutral",
                hoverLabel: "Shipped the release",
                stageNames: [],
              },
            ],
            next: [],
            risks: [],
            decisions: [],
          },
        },
      ],
    };
    render(<SlideProductCard card={card} authorsById={authorsById} />);

    const risks = screen.getByRole("heading", { name: "Risks" });
    expect(risks).toHaveClass("max-sm:hidden");
    const empty = screen.getByLabelText("No Risks");
    expect(empty).toHaveTextContent("—");
    expect(empty).toHaveTextContent("No risks");
    const current = screen.getByRole("heading", { name: "Current work" });
    expect(current).not.toHaveClass("max-sm:hidden");
  });

  it("renders Russian product status, subsection, and empty cell labels when locale is ru", () => {
    const grid = buildSlideGridModel({
      locale: "ru",
      section: makeReportSectionFixture({
        projects: [{ projectId: "p1", projectName: "Alpha", trafficLight: "green" }],
        items: [
          {
            projectId: "p1",
            activityId: null,
            type: "current",
            text: "Релиз завершён",
            tag: "",
            carriedOver: false,
            workflowStatus: "done",
          },
        ],
      }),
    });
    const card = expectDefined(grid.products[0]);
    render(
      <I18nProvider initialLocale="ru">
        <SlideProductCard card={card} authorsById={authorsById} />
      </I18nProvider>,
    );

    expect(screen.getByText("Уровень продукта")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Текущая работа" })).toBeInTheDocument();
    expect(screen.getByLabelText("Нет рисков")).toHaveTextContent("Нет рисков");
    expect(screen.getByLabelText("Нет решений")).toHaveTextContent("Нет решений");
  });

  it("uses the product status glyph on a subsection header instead of a coloured dot", () => {
    const card: GridProductCard = {
      id: "p1",
      name: "Alpha",
      status: null,
      unbackedMark: null,
      noData: false,
      subsections: [
        {
          kind: "project",
          id: "activity-1",
          name: "Delta",
          note: null,
          linkedProducts: [],
          status: "yellow",
          showStages: false,
          columns: {
            current: [
              {
                id: "row-1",
                text: "Update",
                authorId: "a1",
                tone: "neutral",
                hoverLabel: "In progress",
                stageNames: [],
              },
            ],
            next: [],
            risks: [],
            decisions: [],
          },
        },
      ],
    };
    render(<SlideProductCard card={card} authorsById={authorsById} />);

    const mark = screen.getByRole("img", { name: "At Risk" });
    expect(mark).toBeInTheDocument();
    expect(mark.querySelector("svg")).not.toBeNull();
    expect(mark.closest("div")).not.toHaveTextContent("At Risk");
  });

  it("says the product status in words but hides its name when the slide titles one product", () => {
    const name = "Core Product";
    render(
      <SlideProductCard
        card={productCard("green", name)}
        authorsById={authorsById}
        hideProductName
      />,
    );

    expect(screen.queryByTitle(name)).not.toBeInTheDocument();
    const heading = screen.getByRole("heading");
    expect(heading).toHaveTextContent(name);
    expect(heading.querySelector(".sr-only")).toHaveTextContent(name);
    expect(screen.getByText("On Track")).not.toHaveClass("sr-only");
    expect(heading.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    // In the flow, so a long first subsection name wraps around the status.
    expect(heading).toHaveClass("sm:float-right");
    expect(heading).not.toHaveClass("sm:absolute");
  });

  it("shows no status word on a titled product without a status", () => {
    render(
      <SlideProductCard
        card={productCard(null, "Core Product")}
        authorsById={authorsById}
        hideProductName
      />,
    );

    const heading = screen.getByRole("heading", { name: "Core Product" });
    expect(heading.querySelector("svg")).toBeNull();
  });

  it("omits linked-product repetition on a single-product slide", () => {
    const grid = buildSlideGridModel({
      section: makeReportSectionFixture({
        projects: [{ projectId: "p1", projectName: "Alpha", trafficLight: "green" }],
        activities: [
          {
            activityId: "activity-1",
            activityName: "Operations",
            status: "green",
            linkedProducts: [{ productId: "p1", productName: "Alpha" }],
          },
        ],
      }),
    });
    const card = expectDefined(grid.products[0]);
    render(<SlideProductCard card={card} authorsById={authorsById} hideProductName />);

    expect(screen.getByText("Operations")).toBeInTheDocument();
    expect(screen.queryByText(/Linked products:/)).not.toBeInTheDocument();
  });

  it("keeps the other linked products when the titled product is omitted", () => {
    const card: GridProductCard = {
      id: "p1",
      name: "Alpha",
      status: "green",
      unbackedMark: null,
      noData: false,
      subsections: [
        {
          kind: "project",
          id: "activity-1",
          name: "Operations",
          note: null,
          linkedProducts: [
            { productId: "p1", productName: "Alpha" },
            { productId: "p2", productName: "Beta" },
            { productId: "p3", productName: "Gamma" },
          ],
          status: "green",
          showStages: false,
          columns: { current: [], next: [], risks: [], decisions: [] },
        },
      ],
    };
    render(<SlideProductCard card={card} authorsById={authorsById} hideProductName />);

    expect(screen.getByText("Operations")).toBeInTheDocument();
    expect(screen.getByText("Linked products: Beta, Gamma")).toBeInTheDocument();
  });
});
