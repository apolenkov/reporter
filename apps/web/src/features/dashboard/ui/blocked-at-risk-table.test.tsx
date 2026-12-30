// @vitest-environment jsdom

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  buildEscalationsFromReadSections,
  reportSectionReadModelSchema,
} from "@weeklyreport/shared";
import * as React from "react";
import { describe, expect, it, vi } from "vitest";

import { makeReportSectionFixture } from "../../../test-utils/report-section-fixtures";
import { mapWeeklyDashboardData } from "../model/dashboard";
import { escalationToBlockedItem } from "../model/dashboard-escalations";
import { queueReport } from "../model/dashboard-queue.fixtures";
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

  it.each([false, true])("shows the assignee alone without a stage, expanded=%s", (expanded) => {
    const items = oneItem.map((item) => ({ ...item, stage: "" }));
    render(<BlockedAtRiskTable items={items} expanded={expanded} />);
    expect(screen.getByText("Dmitry")).toBeVisible();
  });

  it("wraps product, stage and lead names instead of cutting them", () => {
    render(<BlockedAtRiskTable items={oneItem} />);

    for (const name of ["Billing", "Needs approval", /Testing · Dmitry/]) {
      for (const text of screen.getAllByText(name)) {
        expect(text).not.toHaveClass("truncate");
        expect(text).toHaveClass("break-words");
        expect(text).not.toHaveClass("hyphens-auto");
      }
    }
  });

  it("keeps long product names whole in meaning on a narrow card", () => {
    const item = oneItem[0];
    if (!item) throw new Error("expected blocked fixture");
    render(
      <BlockedAtRiskTable
        items={[
          { ...item, product: "Платёжный шлюз", description: "Шлюз безопасности" },
          { ...item, product: "AI/ML конвейер", description: "Риск конвейера" },
        ]}
      />,
    );

    for (const name of ["Платёжный шлюз", "Шлюз безопасности", "AI/ML конвейер"]) {
      const text = screen.getByText(name);
      expect(text).toBeVisible();
      expect(text).toHaveClass("break-words");
      expect(text).not.toHaveClass("hyphens-auto");
      expect(text).not.toHaveClass("truncate", "text-ellipsis", "line-clamp-1");
    }
  });

  it("shows nothing at all without issues", () => {
    const { container } = render(<BlockedAtRiskTable items={[]} />);

    expect(container).toBeEmptyDOMElement();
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

  it("names adjacent preview issues once and keeps the name accessible on each link", () => {
    render(<BlockedAtRiskTable items={sameProduct} />);

    const rows = Array.from(document.querySelectorAll("[data-blocked-row]"));
    expect(rows.map((row) => row.textContent)).toEqual([
      "BlockedMarketing PortalVendor patch pendingDev · Anna",
      "At riskMarketing PortalQA capacity shortTesting · Boris",
    ]);
    const [first, repeated] = screen.getAllByText("Marketing Portal");
    expect(first?.closest(".sr-only")).toBeNull();
    expect(repeated?.closest(".sr-only")).toBeInTheDocument();
  });

  it("repeats the name after a different product without moving or adding a row", () => {
    const item = sameProduct[0];
    if (!item) throw new Error("missing fixture");
    render(
      <BlockedAtRiskTable
        items={[
          item,
          { ...item, productId: "other", product: "Billing" },
          { ...item, description: "Third" },
          { ...item, description: "Fourth" },
        ]}
      />,
    );
    const rows = [...document.querySelectorAll("[data-blocked-row]")];
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Marketing Portal");
    expect(rows[1]).toHaveTextContent("Billing");
    expect(rows[2]).toHaveTextContent("Marketing PortalThird");
    expect(screen.queryByText("Fourth")).toBeNull();
  });

  it("omits a red note when a different lead explains a blocker on the same product", () => {
    const [blocked, risk] = sameProduct;
    if (!blocked || !risk) throw new Error("missing fixture");
    const flagged = { ...risk, unbackedMark: "red" as const };
    const { rerender } = render(<BlockedAtRiskTable items={[flagged, blocked]} expanded />);
    expect(screen.getByText("Vendor patch pending")).toBeVisible();
    expect(screen.queryByText("Unknown: no risk recorded")).toBeNull();
    rerender(<BlockedAtRiskTable items={[flagged, { ...blocked, description: "  " }]} expanded />);
    expect(screen.getByText("Unknown: no risk recorded")).toBeVisible();
  });

  it("groups only the expanded issues by product identity and keeps every risk link", () => {
    const items = sameProduct.map((item, index) => ({
      ...item,
      reportId: "report",
      riskId: `risk-${index}`,
    }));
    const first = items[0];
    if (!first) throw new Error("missing fixture");
    render(
      <BlockedAtRiskTable
        items={[
          ...items,
          { ...first, productId: "another", description: "Separate product", riskId: "risk-other" },
        ]}
        expanded
      />,
    );
    expect(screen.getAllByText("Marketing Portal")).toHaveLength(2);
    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([
      expect.stringContaining("#report-risk-risk-0"),
      expect.stringContaining("#report-risk-risk-1"),
      expect.stringContaining("#report-risk-risk-other"),
    ]);
    expect(links[0]).toHaveTextContent("Dev");
    expect(links[0]).toHaveTextContent("Anna");
    expect(links[1]).toHaveTextContent("Boris");
    expect(screen.getByText("Vendor patch pending")).toBeVisible();
    expect(screen.getByText("QA capacity short")).toBeVisible();
  });

  it("groups blocked products before at-risk products", () => {
    const risk = { ...itemWithDescription(1), product: "Risk product" };
    const blocked = { ...itemWithDescription(2), product: "Blocked product" };
    render(<BlockedAtRiskTable items={[risk, blocked]} expanded />);

    expect(
      screen.getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent),
    ).toEqual(["Blocked product", "Risk product"]);
    const [first] = screen.getAllByRole("heading", { level: 3 });
    expect(first?.closest("header")).toHaveClass("mb-2");
    expect(first?.closest("ul")).toHaveClass("space-y-4");
  });

  it("keeps only the product title above a single issue and status", () => {
    render(<BlockedAtRiskTable items={oneItem} expanded />);

    const heading = screen.getByRole("heading", { name: "Billing" });
    expect(heading.parentElement).toHaveTextContent(/^Billing$/);
    expect(screen.getAllByText("Blocked")).toHaveLength(1);
    expect(screen.getByText("Needs approval")).toBeVisible();
  });

  it("does not contradict a real reason with a missing reason note", () => {
    const item = oneItem[0];
    if (!item) throw new Error("expected blocked fixture");
    render(
      <BlockedAtRiskTable
        items={[{ ...item, severity: "at-risk", unbackedMark: "yellow" }]}
        expanded
      />,
    );
    expect(screen.getByText("Needs approval")).toBeVisible();
    expect(screen.queryByText("The reporter did not specify the reason for the status")).toBeNull();
  });

  it("keeps the missing reason note when no reason is shown", () => {
    const item = oneItem[0];
    if (!item) throw new Error("expected blocked fixture");
    render(
      <BlockedAtRiskTable
        items={[{ ...item, severity: "at-risk", unbackedMark: "yellow", description: "" }]}
        expanded
      />,
    );
    expect(
      screen.getByText("The reporter did not specify the reason for the status"),
    ).toBeVisible();
  });

  it("keeps a red mark out of the preview and says it under the product name once expanded", () => {
    const item = oneItem[0];
    if (!item) throw new Error("expected blocked fixture");
    const items = [{ ...item, severity: "at-risk" as const, unbackedMark: "red" as const }];
    const { rerender } = render(<BlockedAtRiskTable items={items} expanded={false} />);

    expect(screen.queryByText("Unknown: no risk recorded")).toBeNull();
    rerender(<BlockedAtRiskTable items={items} expanded />);
    const note = screen.getByText("Unknown: no risk recorded");
    expect(note).toBeVisible();
    expect(note.parentElement).toHaveTextContent("BillingUnknown: no risk recorded");
    expect(screen.queryByText("Blocked")).toBeNull();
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
    const more = screen.getByRole("button", { name: "All 4 issues" });
    expect(more).toHaveAttribute("aria-expanded", "false");
    const contentId = more.getAttribute("aria-controls");
    if (!contentId) throw new Error("Show more control is missing aria-controls");

    fireEvent.click(more);
    expect(screen.getByText("Reason 3")).toBeVisible();
    const collapse = screen.getByRole("button", { name: "Collapse" });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    expect(collapse).toHaveAttribute("aria-controls", contentId);

    expect(collapse.querySelector("[aria-hidden=true]")).toHaveAttribute(
      "data-label",
      "All 4 issues",
    );
    collapse.focus();
    fireEvent.click(collapse);
    expect(screen.queryByText("Reason 3")).not.toBeInTheDocument();
    const showMore = screen.getByRole("button", { name: "All 4 issues" });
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

  it("counts every issue in the control, repeated products too", () => {
    render(<BlockedAtRiskTable items={[1, 2, 3, 4].map((index) => itemWithDescription(index))} />);

    expect(screen.getByRole("button", { name: "All 4 issues" })).toBeVisible();
    expect(screen.getAllByText("Billing")).toHaveLength(3);
  });

  it("puts the issue reason on its own full-width line in a narrow card", () => {
    render(<BlockedAtRiskTable items={oneItem} />);

    const row = document.querySelector("[data-blocked-row]");
    if (!(row instanceof HTMLElement)) throw new TypeError("expected issue row");
    expect(row).toHaveClass("flex", "flex-wrap");
    expect(within(row).getByText("Needs approval")).toHaveClass("basis-full", "break-words");
  });

  it("keeps the assignee's name on one line", () => {
    render(
      <BlockedAtRiskTable items={oneItem.map((item) => ({ ...item, assignee: "Ann Lee" }))} />,
    );

    expect(document.querySelector("[data-blocked-row]")?.textContent).toContain("Ann\u00A0Lee");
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

    fireEvent.click(screen.getByRole("button", { name: "All 4 issues" }));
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

describe("BlockedAtRiskTable — admitted repeated risks", () => {
  function admittedItems(duplicate: boolean) {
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
    return {
      section,
      items: buildEscalationsFromReadSections([section])
        .filter((row) => row.type === "blocked")
        .map((row) => ({ ...escalationToBlockedItem(row), includesDrafts: false })),
    };
  }
  it("opens each identical risk in the author's report with Enter or a click", async () => {
    const { section } = admittedItems(true);
    const report = {
      ...queueReport([section]),
      escalations: buildEscalationsFromReadSections([section]),
    };
    const { blockedAtRisk } = mapWeeklyDashboardData({ weeklyReport: report });
    const user = userEvent.setup();
    const activated: string[] = [];
    const { container } = render(<BlockedAtRiskTable items={blockedAtRisk} />);
    container.addEventListener("click", (event) => {
      event.preventDefault();
      if (event.target instanceof Element)
        activated.push(event.target.closest("a")?.getAttribute("href") ?? "");
    });
    const targets = section.risks.map(
      (risk) =>
        `/head/report/${report.reportId}?authorId=${section.authorId}&scope=lead#report-risk-${risk.id ?? "missing"}`,
    );
    const links = screen.getAllByRole("link", { name: /Needs approval/u });
    expect(links.map((link) => link.getAttribute("href"))).toEqual(targets);
    await user.tab();
    expect(links[0]).toHaveFocus();
    await user.keyboard("{Enter}");
    const second = links.at(1);
    if (!second) throw new Error("Missing second risk");
    await user.click(within(second).getByText("Needs approval"));
    expect(activated).toEqual(targets);
  });

  it.each([true, false])(
    "retains all admitted risks without duplicate keys, duplicate=%s",
    (duplicate) => {
      const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
      try {
        const { items } = admittedItems(duplicate);
        const rendered = render(<BlockedAtRiskTable items={items} />);
        const rows = () => rendered.container.querySelectorAll("[data-blocked-row]");
        expect(rows()).toHaveLength(2);
        rendered.rerender(<BlockedAtRiskTable items={items.slice(0, 1)} />);
        expect(rows()).toHaveLength(1);
        rendered.rerender(<BlockedAtRiskTable items={items} />);
        expect(rows()).toHaveLength(2);
        const keyWarnings = errors.mock.calls.filter((args) =>
          args.some((arg) => typeof arg === "string" && arg.includes("same key")),
        );
        expect(keyWarnings).toEqual([]);
      } finally {
        errors.mockRestore();
      }
    },
  );
});
