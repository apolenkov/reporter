// @vitest-environment jsdom

import { fireEvent, render, screen, within } from "@testing-library/react";
import {
  buildEscalationsFromReadSections,
  reportSectionReadModelSchema,
} from "@weeklyreport/shared";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";

import { makeReportSectionFixture } from "../../../test-utils/report-section-fixtures";
import { escalationToBlockedItem, groupByProduct } from "../model/dashboard-escalations";
import { ProductCard } from "./blocked-at-risk-product-card";
import { BlockedAtRiskTable } from "./blocked-at-risk-table";

const oneItem = [
  {
    includesDrafts: false,
    productId: "10000000-0000-4000-8000-000000000001",
    authorId: "10000000-0000-4000-8000-000000000002",
    severity: "blocked" as const,
    product: "Billing",
    stage: "Testing",
    assignee: "Dmitry",
    description: "Needs approval",
  },
];

function itemWithDescription(index: number) {
  return {
    includesDrafts: false,
    productId: `10000000-0000-4000-8000-00000000000${index}`,
    authorId: `10000000-0000-4000-8000-00000000001${index}`,
    severity: index % 2 === 0 ? ("blocked" as const) : ("at-risk" as const),
    product: "Billing",
    stage: "Testing",
    assignee: "Dmitry",
    description: `Reason ${index}`,
  };
}

describe("BlockedAtRiskTable — aria-hidden on decorative SVG icons", () => {
  it("hides every decorative SVG in the block from the a11y tree", () => {
    const { container } = render(<BlockedAtRiskTable items={oneItem} />);

    const svgs = container.querySelectorAll("svg");
    expect(svgs.length).toBeGreaterThan(0);
    for (const svg of svgs) {
      expect(svg).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("wraps product, stage and lead names instead of cutting them", () => {
    render(<BlockedAtRiskTable items={oneItem} />);

    for (const name of ["Billing", "Testing", "Dmitry"]) {
      for (const text of screen.getAllByText(name)) expect(text).not.toHaveClass("truncate");
    }
  });

  it("keeps the empty state readable without a control", () => {
    render(<BlockedAtRiskTable items={[]} />);

    expect(screen.getByRole("heading", { name: "Blocked & At Risk" })).toBeVisible();
    expect(screen.getByText("Blocked & At Risk")).toHaveClass(
      "text-[var(--color-muted-foreground)]",
    );
    expect(screen.getByText("0 issues")).toBeVisible();
    expect(screen.getByText("0 issues")).toHaveClass("text-[var(--color-muted-foreground)]");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});

describe("BlockedAtRiskTable — preview and grouping by product", () => {
  it.each([
    [true, "drafts included"],
    [false, "submitted only"],
  ])("says which sections the listed issues come from, drafts=%s", (includesDrafts, scope) => {
    render(<BlockedAtRiskTable items={oneItem.map((item) => ({ ...item, includesDrafts }))} />);

    expect(screen.getByText(scope)).toBeInTheDocument();
  });

  const sameProduct = [
    {
      includesDrafts: false,
      productId: "10000000-0000-4000-8000-000000000001",
      authorId: "10000000-0000-4000-8000-000000000002",
      severity: "blocked" as const,
      product: "Marketing Portal",
      stage: "Dev",
      assignee: "Anna",
      description: "Vendor patch pending",
    },
    {
      includesDrafts: false,
      productId: "10000000-0000-4000-8000-000000000001",
      authorId: "10000000-0000-4000-8000-000000000003",
      severity: "at-risk" as const,
      product: "Marketing Portal",
      stage: "Testing",
      assignee: "Boris",
      description: "QA capacity short",
    },
  ];

  it("shows the shared product name once as a card header, not on every issue row", () => {
    render(<BlockedAtRiskTable items={sameProduct} />);

    const headings = screen.getAllByRole("heading", {
      name: "Marketing Portal",
    });
    expect(headings).toHaveLength(1);
    expect(screen.getAllByText("Marketing Portal")).toHaveLength(1);
    const card = headings[0]?.closest("div.overflow-hidden");
    if (!(card instanceof HTMLElement)) throw new TypeError("expected product card");
    expect(within(card).getByText("MP")).toBeVisible();
    expect(within(card).getByText("Anna · Boris")).toBeVisible();
    expect(within(card).getAllByText("Blocked")).toHaveLength(2);
    expect(within(card).getByText("At risk")).toBeVisible();

    const blockedRow = card.querySelector('[data-blocked-row="blocked"]');
    const atRiskRow = card.querySelector('[data-blocked-row="at-risk"]');
    if (!(blockedRow instanceof HTMLElement) || !(atRiskRow instanceof HTMLElement)) {
      throw new TypeError("expected issue rows");
    }
    expect(blockedRow).toHaveTextContent("DevAnnaBlockedVendor patch pending");
    expect(atRiskRow).toHaveTextContent("TestingBorisAt riskQA capacity short");
  });

  it("renders a separate product card per product, preserving first-appearance order", () => {
    render(
      <BlockedAtRiskTable
        items={[
          ...sameProduct,
          {
            includesDrafts: false,
            productId: "10000000-0000-4000-8000-000000000004",
            authorId: "10000000-0000-4000-8000-000000000005",
            severity: "at-risk",
            product: "Billing",
            stage: "Dev",
            assignee: "Dmitry",
            description: "OAuth delay",
          },
        ]}
      />,
    );

    const headings = screen.getAllByRole("heading", { level: 3 });
    expect(headings.map((h) => h.textContent)).toEqual(["Marketing Portal", "Billing"]);
    const billingHeader = screen.getByRole("heading", {
      name: "Billing",
    }).parentElement;
    if (!billingHeader) throw new Error("expected billing header");
    expect(within(billingHeader).getByText("At risk")).toHaveStyle({
      color: "var(--color-status-at-risk-fg)",
    });
    expect(screen.getByText("3 issues")).toBeVisible();
  });

  it("uses the singular noun when exactly one issue exists", () => {
    render(<BlockedAtRiskTable items={oneItem} />);
    expect(screen.getByText("1 issue")).toBeVisible();
    expect(screen.queryByText("1 issues")).toBeNull();
  });

  it("keeps the header at the risk's severity and notes a red mark beside it", () => {
    const item = oneItem[0];
    if (!item) throw new Error("expected blocked fixture");
    render(
      <BlockedAtRiskTable
        items={[
          {
            ...item,
            severity: "at-risk",
            unbackedMark: "red",
          },
        ]}
      />,
    );

    expect(screen.getByTestId("product-header-status")).toHaveTextContent("At risk");
    expect(screen.getByText("Blocked status without a blocker")).toBeVisible();
    expect(screen.queryByText("Blocked")).toBeNull();
  });

  it("labels the header Blocked when a blocked row backs it", () => {
    render(<BlockedAtRiskTable items={oneItem} />);

    expect(screen.getByTestId("product-header-status")).toHaveTextContent("Blocked");
  });

  it("renders separate cards for distinct products with the same display name", () => {
    const first = sameProduct[0];
    const second = sameProduct[1];
    if (!first || !second) throw new Error("expected two product fixtures");

    render(
      <BlockedAtRiskTable
        items={[
          first,
          {
            ...second,
            productId: "10000000-0000-4000-8000-000000000006",
            description: "Other same-name product",
          },
        ]}
      />,
    );

    expect(screen.getAllByRole("heading", { name: "Marketing Portal" })).toHaveLength(2);
    expect(screen.getByText("Vendor patch pending")).toBeVisible();
    expect(screen.getByText("Other same-name product")).toBeVisible();
  });
});

describe("BlockedAtRiskTable — preview and show more", () => {
  it("shows the first three issues with blocked before at-risk without expanding", () => {
    render(<BlockedAtRiskTable items={[1, 2, 3, 4].map((index) => itemWithDescription(index))} />);

    expect(screen.getByText("Reason 2")).toBeVisible();
    expect(screen.getByText("Reason 4")).toBeVisible();
    expect(screen.getByText("Reason 1")).toBeVisible();
    expect(screen.queryByText("Reason 3")).not.toBeInTheDocument();
    const rows = Array.from(document.querySelectorAll<HTMLElement>("[data-blocked-row]"));
    expect(rows.map((row) => row.dataset.blockedRow)).toEqual(["blocked", "blocked", "at-risk"]);
    const more = screen.getByRole("button", { name: "Show 1 more issue" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    const contentId = more.getAttribute("aria-controls");
    if (!contentId) throw new Error("Show more control is missing aria-controls");

    fireEvent.click(more);
    expect(screen.getByText("Reason 3")).toBeVisible();
    const collapse = screen.getByRole("button", { name: "Collapse" });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    expect(collapse).toHaveAttribute("aria-controls", contentId);

    collapse.focus();
    fireEvent.click(collapse);
    expect(screen.queryByText("Reason 3")).not.toBeInTheDocument();
    const showMore = screen.getByRole("button", { name: "Show 1 more issue" });
    expect(showMore).toBeVisible();
    expect(showMore).toHaveFocus();
  });

  it("shows a blocked issue first when three at-risk issues precede it", () => {
    const atRisk = [1, 2, 3].map((index) => ({
      productId: `10000000-0000-4000-8000-00000000010${index}`,
      authorId: "10000000-0000-4000-8000-000000000101",
      severity: "at-risk" as const,
      product: `Risk Product ${index}`,
      stage: "Testing",
      assignee: "Anna",
      description: `Risk ${index}`,
      includesDrafts: false,
    }));
    const blocked = {
      productId: "10000000-0000-4000-8000-000000000200",
      authorId: "10000000-0000-4000-8000-000000000201",
      severity: "blocked" as const,
      product: "Blocked Product",
      stage: "Dev",
      assignee: "Boris",
      description: "Blocked reason",
      includesDrafts: false,
    };

    render(<BlockedAtRiskTable items={[...atRisk, blocked]} />);

    const rows = Array.from(document.querySelectorAll("[data-blocked-row]"));
    expect(rows[0]).toHaveTextContent("Blocked reason");
    expect(rows[0]).toHaveAttribute("data-blocked-row", "blocked");
    expect(screen.getByText("Risk 1")).toBeVisible();
    expect(screen.getByText("Risk 2")).toBeVisible();
    expect(screen.queryByText("Risk 3")).not.toBeInTheDocument();
  });

  it("counts every product issue in the card header and assignee line", () => {
    const productId = "10000000-0000-4000-8000-000000000301";
    const base = {
      productId,
      product: "Marketing Portal",
      stage: "Testing",
      includesDrafts: false,
    };
    const items = [
      {
        ...base,
        authorId: "10000000-0000-4000-8000-000000000302",
        severity: "blocked" as const,
        assignee: "Anna",
        description: "Blocked one",
      },
      {
        ...base,
        authorId: "10000000-0000-4000-8000-000000000302",
        severity: "blocked" as const,
        assignee: "Anna",
        description: "Blocked two",
      },
      {
        ...base,
        authorId: "10000000-0000-4000-8000-000000000302",
        severity: "blocked" as const,
        assignee: "Anna",
        description: "Blocked three",
      },
      {
        ...base,
        authorId: "10000000-0000-4000-8000-000000000303",
        severity: "at-risk" as const,
        assignee: "Boris",
        description: "Hidden risk",
      },
    ];

    render(<BlockedAtRiskTable items={items} />);

    expect(screen.queryByText("Hidden risk")).not.toBeInTheDocument();
    const card = screen
      .getByRole("heading", { name: "Marketing Portal" })
      .closest("div.overflow-hidden");
    if (!(card instanceof HTMLElement)) throw new TypeError("expected product card");
    expect(within(card).getByText("Anna · Boris")).toBeVisible();
    expect(within(card).getByTestId("product-header-status")).toHaveTextContent("Blocked");
    expect(card.querySelectorAll("[data-blocked-row]")).toHaveLength(3);
  });

  it("puts the issue reason on its own full-width row on narrow screens", () => {
    render(<BlockedAtRiskTable items={oneItem} />);

    const row = document.querySelector("[data-blocked-row]");
    if (!(row instanceof HTMLElement)) throw new TypeError("expected issue row");
    expect(row).toHaveClass(
      "grid-cols-[0.1875rem_minmax(0,1fr)]",
      "sm:grid-cols-[0.1875rem_minmax(0,7.25rem)_minmax(0,1fr)_auto]",
    );
    const reason = within(row).getByText("Needs approval");
    expect(reason).toHaveClass("col-start-2", "row-start-2", "sm:col-start-3");
    // Beside the stage while both fit; large text drops the badge under it.
    const badgeRow = within(row).getByText("Testing").parentElement?.parentElement;
    expect(badgeRow).toHaveClass("flex-wrap", "sm:contents");
    expect(badgeRow).toContainElement(within(row).getByText("Blocked"));
  });

  it("renders no toggle when three or fewer issues are all visible", () => {
    render(<BlockedAtRiskTable items={[1, 2, 3].map((index) => itemWithDescription(index))} />);

    expect(screen.getByText("Reason 3")).toBeVisible();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders no collapse control when an expanded block has nothing more to reveal", () => {
    render(
      <BlockedAtRiskTable
        items={[1, 2, 3].map((index) => itemWithDescription(index))}
        expanded
        onExpandedChange={vi.fn()}
      />,
    );

    expect(screen.getByText("Reason 3")).toBeVisible();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("expands and collapses through the controlled URL state", () => {
    const onExpandedChange = vi.fn();
    const { rerender } = render(
      <BlockedAtRiskTable
        items={[1, 2, 3, 4].map((index) => itemWithDescription(index))}
        expanded={false}
        onExpandedChange={onExpandedChange}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Show 1 more issue" }));
    expect(onExpandedChange).toHaveBeenCalledWith(true);
    expect(screen.queryByText("Reason 3")).not.toBeInTheDocument();

    rerender(
      <BlockedAtRiskTable
        items={[1, 2, 3, 4].map((index) => itemWithDescription(index))}
        expanded
        onExpandedChange={onExpandedChange}
      />,
    );
    expect(screen.getByText("Reason 3")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Collapse" }));
    expect(onExpandedChange).toHaveBeenCalledWith(false);
  });
});

describe("ProductCard — admitted repeated risks and canonical avatars", () => {
  function admittedGroup(duplicate: boolean) {
    const projectId = "90000000-0000-4000-8000-000000000001";
    const risks = [
      {
        id: "90000000-0000-4000-8000-000000000002",
        stableId: "90000000-0000-4000-8000-000000000003",
        projectId,
        risk: "Needs approval",
        impact: "Delayed",
        mitigation: "Ask owner",
        severity: "blocked" as const,
        stageNames: ["Testing"],
      },
      {
        id: "90000000-0000-4000-8000-000000000004",
        stableId: "90000000-0000-4000-8000-000000000005",
        projectId,
        risk: duplicate ? "Needs approval" : "Other approval",
        impact: "Delayed",
        mitigation: "Ask owner",
        severity: "blocked" as const,
        stageNames: ["Testing"],
      },
    ];
    const section = reportSectionReadModelSchema.parse(
      makeReportSectionFixture({
        projects: [{ projectId, projectName: "Billing", trafficLight: "green" }],
        risks,
      }),
    );
    const group = groupByProduct(
      buildEscalationsFromReadSections([section])
        .filter((row) => row.type === "blocked")
        .map((row) => ({ ...escalationToBlockedItem(row), includesDrafts: false })),
    )[0];
    if (!group) throw new Error("Expected admitted product group");
    return group;
  }
  it.each([true, false])(
    "retains all admitted risks without duplicate keys, duplicate=%s",
    (duplicate) => {
      const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
      try {
        const group = admittedGroup(duplicate);
        const rendered = render(<ProductCard group={group} />);
        expect(rendered.container.querySelectorAll("[data-blocked-row]")).toHaveLength(2);
        const keyWarnings = errors.mock.calls.filter((args) =>
          args.some((arg) => typeof arg === "string" && arg.includes("same key")),
        );

        const first = group.items[0];
        if (!first) throw new Error("Expected admitted risk");
        rendered.rerender(<ProductCard group={{ ...group, items: [first] }} />);
        expect(rendered.container.querySelectorAll("[data-blocked-row]")).toHaveLength(1);
        rendered.rerender(<ProductCard group={group} />);
        expect(rendered.container.querySelectorAll("[data-blocked-row]")).toHaveLength(2);
        expect(keyWarnings).toEqual([]);
      } finally {
        errors.mockRestore();
      }
    },
  );
  it.each([
    ["Billing", "BI"],
    ["Marketing Portal", "MP"],
    ["😀 Portal", "😀P"],
    [" ".repeat(3), "??"],
  ])("uses the existing canonical avatar for %s", (product, initials) => {
    render(<ProductCard group={{ ...admittedGroup(false), product }} />);
    expect(screen.getByText(initials)).toBeInTheDocument();
  });
});
