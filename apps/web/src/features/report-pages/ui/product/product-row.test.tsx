import { readFileSync } from "node:fs";
import path from "node:path";

import { fireEvent, render, screen } from "@testing-library/react";
import postcss from "postcss";
import { afterEach, describe, expect, it, vi } from "vitest";

import { UI_SRC } from "../../../../shared/ui/style/design-css.test-support";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import {
  itemRows,
  makeDecision,
  makeItem,
  makeReport,
  makeRisk,
  ProductRowFixture,
  reportWithContent,
} from "./product-accordion.fixtures.js";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/head/report",
}));

describe("ProductRow prioritized items", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps the lead surname outside automatic hyphenation in a product heading", () => {
    const leads = "Платёжникова";
    render(<ProductRowFixture report={makeReport({ leads })} />);
    const name = screen.getByText(leads);
    expect(name.closest("h3")).not.toBeNull();
    const styles = postcss.parse(readFileSync(path.join(UI_SRC, "styles/utilities.css"), "utf8"));
    styles.walkDecls("hyphens", ({ parent, value }) => {
      if (value === "auto" && parent?.type === "rule" && "selector" in parent) {
        expect(name.closest(parent.selector)).toBeNull();
      }
    });
  });

  it("renders duplicate-rank prioritized items without a React key warning", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const { container } = render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          currentWeek: [
            makeItem({ id: "a", text: "First priority", priorityRank: 1 }),
            makeItem({ id: "b", text: "Second priority", priorityRank: 1 }),
            makeItem({ id: "c", text: "Third priority", priorityRank: 2 }),
          ],
        })}
      />,
    );

    const texts = itemRows(container).map((row) => row.textContent);
    expect(texts[0]).toContain("First priority");
    expect(texts[1]).toContain("Second priority");
    expect(texts[2]).toContain("Third priority");

    const sameKeyWarning = errorSpy.mock.calls.find((call) =>
      call.some((arg) => String(arg).includes("same key")),
    );
    expect(sameKeyWarning).toBeUndefined();
  });

  it("sorts prioritized items first (rank asc), unranked keep their order", () => {
    const { container } = render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          currentWeek: [
            makeItem({ id: "u1", text: "Unranked one" }),
            makeItem({ id: "r2", text: "Rank two", priorityRank: 2 }),
            makeItem({ id: "r1", text: "Rank one", priorityRank: 1 }),
            makeItem({ id: "u2", text: "Unranked two" }),
          ],
        })}
      />,
    );

    const texts = itemRows(container).map((row) => row.textContent);
    expect(texts[0]).toContain("Rank one");
    expect(texts[1]).toContain("Rank two");
    expect(texts[2]).toContain("Unranked one");
    expect(texts[3]).toContain("Unranked two");
  });

  it("prioritized item carries a gold rank mark; unranked items carry none", () => {
    render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          currentWeek: [
            makeItem({ id: "r1", text: "Ranked", priorityRank: 1 }),
            makeItem({ id: "u1", text: "Unranked" }),
          ],
        })}
      />,
    );

    expect(screen.getByText("Priority 1")).toHaveTextContent("1");
    expect(screen.queryByText("Priority 2")).not.toBeInTheDocument();
  });

  it("renders a rank mark per priority (several priorities scale)", () => {
    render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          currentWeek: [
            makeItem({ id: "r1", text: "One", priorityRank: 1 }),
            makeItem({ id: "r2", text: "Two", priorityRank: 2 }),
          ],
        })}
      />,
    );
    expect(screen.getByText("Priority 1")).toHaveTextContent("1");
    expect(screen.getByText("Priority 2")).toHaveTextContent("2");
  });

  it("pluralizes the Current Week count: '1 item' at one, 'N items' otherwise", () => {
    const { rerender } = render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          currentWeek: [makeItem({ id: "c1", text: "Only item" })],
        })}
      />,
    );
    expect(screen.getByText("Current Week")).toBeInTheDocument();
    expect(screen.getByText("1 item")).toBeInTheDocument();

    rerender(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          currentWeek: [
            makeItem({ id: "c1", text: "First" }),
            makeItem({ id: "c2", text: "Second" }),
          ],
        })}
      />,
    );
    expect(screen.getByText("2 items")).toBeInTheDocument();
  });

  it("does not render a TOP PRIORITIES section even when priorities data is present", () => {
    render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          currentWeek: [makeItem({ id: "c1" })],
          priorities: [{ id: "priority-1", rank: 1, text: "Legacy priority entry" }],
        })}
      />,
    );

    expect(screen.queryByText("Top Priorities")).not.toBeInTheDocument();
    expect(screen.queryByText("Legacy priority entry")).not.toBeInTheDocument();
  });
});

describe("ProductRow — item status badge", () => {
  it("renders a next commitment, cancellation reason, and expandable outcome audit", () => {
    render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          currentWeek: [
            makeItem({
              id: "continued",
              text: "Delivered API endpoints",
              nextStepText: "Validate production metrics",
            }),
            makeItem({
              id: "cancelled",
              text: "Migrate the legacy client",
              resolution: {
                kind: "wont_do",
                eventId: "10000000-0000-4000-8000-000000000101",
                reason: "The dependency was retired",
                actorId: "10000000-0000-4000-8000-000000000102",
                actorName: "Alex Lead",
                occurredAt: "2026-09-05T08:30:00.000Z",
                previousState: {
                  type: "next",
                  workflowStatus: "planned",
                  pausedReason: null,
                  nextStepText: null,
                  text: null,
                },
              },
              outcomeHistory: [
                {
                  id: "10000000-0000-4000-8000-000000000103",
                  stableId: "10000000-0000-4000-8000-000000000104",
                  outcome: "wont_do",
                  reason: "The dependency was retired",
                  actorId: "10000000-0000-4000-8000-000000000102",
                  actorName: "Alex Lead",
                  occurredAt: "2026-09-05T08:30:00.000Z",
                  beforeState: {
                    type: "next",
                    workflowStatus: "planned",
                    pausedReason: null,
                    nextStepText: null,
                    text: null,
                  },
                  afterState: {
                    type: "next",
                    workflowStatus: "planned",
                    pausedReason: null,
                    nextStepText: null,
                    text: null,
                  },
                  reversesEventId: null,
                },
              ],
            }),
          ],
        })}
      />,
    );

    expect(screen.getByText("Next commitment: Validate production metrics")).toBeInTheDocument();
    expect(screen.getByText("Won't do: The dependency was retired")).toBeInTheDocument();
    expect(screen.getAllByText("In progress")).toHaveLength(1);

    fireEvent.click(screen.getByText("Outcome history"));
    expect(
      screen.getByText(/Marked Won't do by Alex Lead.*The dependency was retired/),
    ).toBeInTheDocument();
  });

  it("maps each workflow status to its badge label", () => {
    render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          currentWeek: [
            makeItem({ id: "b", text: "B", status: "blocked" }),
            makeItem({ id: "p", text: "P", status: "in-progress" }),
            makeItem({ id: "d", text: "D", status: "completed" }),
          ],
          nextWeek: [makeItem({ id: "n", text: "N", status: "planned" })],
        })}
      />,
    );
    expect(screen.getByText("Blocked")).toBeInTheDocument();
    expect(screen.getByText("In progress")).toBeInTheDocument();
    expect(screen.getByText("Done")).toBeInTheDocument();
    expect(screen.getByText("Planned")).toHaveClass(
      "max-w-full",
      "whitespace-normal",
      "[overflow-wrap:anywhere]",
      "md:px-1.5",
    );
  });

  it("renders an at-risk item with the amber At risk badge and neutral rail", () => {
    const { container } = render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          currentWeek: [makeItem({ id: "r", text: "Risky one", status: "at-risk" })],
        })}
      />,
    );
    const badge = screen.getByText("At risk");
    expect(badge).toHaveClass("bg-[var(--status-badge-bg)]");
    expect(badge.getAttribute("style") ?? "").toContain(
      "--status-badge-bg: var(--color-status-at-risk-bg)",
    );
    expect(badge).toHaveStyle({
      color: "var(--color-status-at-risk-fg)",
    });
    const row = itemRows(container).find((r) => r.textContent.includes("Risky one"));
    const rail = row?.children[1] as HTMLElement | undefined;
    expect(rail?.getAttribute("style") ?? "").toContain("var(--color-border)");
  });

  it("blocked item gets a red rail; non-blocked gets a neutral rail", () => {
    const { container } = render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          currentWeek: [
            makeItem({ id: "b", text: "Blocked one", status: "blocked" }),
            makeItem({ id: "p", text: "Progress one", status: "in-progress" }),
          ],
        })}
      />,
    );
    const railTone = (rowText: string) => {
      const row = itemRows(container).find((r) => r.textContent.includes(rowText));
      // the rail is the row's second grid cell (rank | RAIL | gutter | …)
      const rail = row?.children[1] as HTMLElement | undefined;
      return rail?.getAttribute("style") ?? "";
    };
    expect(railTone("Blocked one")).toContain("var(--color-destructive)");
    expect(railTone("Progress one")).toContain("var(--color-border)");
  });

  it("the stage gutter is identity-only: no status label leaks into it", () => {
    const { container } = render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          currentWeek: [
            makeItem({
              id: "x",
              text: "Work text",
              stage: "Development",
              owner: "AL",
              status: "blocked",
            }),
          ],
        })}
      />,
    );
    const row = expectDefined(itemRows(container)[0]);
    // the gutter (3rd cell) names the stage + owner, never the status word
    const gutter = row.children[2] as HTMLElement | undefined;
    expect(gutter?.textContent).toContain("Development");
    expect(gutter?.textContent).toContain("AL");
    expect(gutter?.textContent).not.toContain("Blocked");
  });
});

describe("ProductRow — header status tone", () => {
  it("uses the readable on-track text token and shows a status icon", () => {
    render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          status: "on-track",
          statusLabel: "On track",
          currentWeek: [makeItem({ id: "c1" })],
        })}
      />,
    );

    const statusLabel = screen.getByText("On track");
    expect(statusLabel).toHaveClass("text-[var(--color-foreground)]");
    const dot = statusLabel.querySelector('[data-status-icon="true"]');
    expect(dot).toHaveClass("rounded-full", "bg-[var(--color-brand-accent)]");
  });
});

describe("ProductRow — owner initials on every row", () => {
  it("renders owner initials on item, risk, and decision rows", () => {
    render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          currentWeek: [makeItem({ id: "c1", text: "Item", owner: "II" })],
          nextWeek: [makeItem({ id: "n1", text: "Next", owner: "NN" })],
          risks: [makeRisk({ id: "k1", owner: "RR" })],
          decisions: [makeDecision({ id: "d1", owner: "DD" })],
        })}
      />,
    );
    expect(screen.getByText("II")).toBeInTheDocument();
    expect(screen.getByText("NN")).toBeInTheDocument();
    expect(screen.getByText("RR")).toBeInTheDocument();
    expect(screen.getByText("DD")).toBeInTheDocument();
  });
});

describe("ProductRow — structured risk row", () => {
  it("renders problem, Impact and Mitigation as separate fields", () => {
    const { container } = render(
      <ProductRowFixture
        defaultOpen
        report={makeReport({
          risks: [
            makeRisk({
              id: "k1",
              stage: "DevOps",
              owner: "IV",
              problem: "Cluster capacity not allocated",
              impact: "Release slips a week",
              mitigation: "Raise an infra ticket",
            }),
          ],
        })}
      />,
    );
    const riskRow = container.querySelector('[data-accordion-row="risk"]');
    expect(riskRow).toHaveTextContent("Cluster capacity not allocated");
    expect(screen.getByText("Impact")).toBeInTheDocument();
    expect(screen.getByText("Release slips a week")).toBeInTheDocument();
    expect(screen.getByText("Mitigation")).toBeInTheDocument();
    expect(screen.getByText("Raise an infra ticket")).toBeInTheDocument();
    // gutter shows stage + owner
    expect(screen.getByText("DevOps")).toBeInTheDocument();
    expect(screen.getByText("IV")).toBeInTheDocument();
  });
});

describe("ProductRow — ChevronDown SVG aria-hidden", () => {
  it("ChevronDown svg has aria-hidden=true in the row", () => {
    const { container } = render(<ProductRowFixture report={reportWithContent} />);
    const button = container.querySelector("button");
    const svg = button?.querySelector("svg[data-print-hide='true']");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveClass("motion-reduce:transition-none");
  });
});

describe("ProductRow — ChevronDown rotation", () => {
  it.each([
    [false, false],
    [true, true],
  ])("points down when closed and up when open (defaultOpen=%s)", (defaultOpen, turned) => {
    const { container } = render(
      <ProductRowFixture report={reportWithContent} defaultOpen={defaultOpen} />,
    );
    const svg = container.querySelector("button")?.querySelector("svg[data-print-hide='true']");
    expect(svg).not.toBeNull();
    expect(svg?.classList.contains("rotate-180")).toBe(turned);
  });
});

describe("ProductRow — expand/collapse grid", () => {
  it("gridTemplateRows=1fr when expanded (defaultOpen=true)", () => {
    const { container } = render(
      <ProductRowFixture report={reportWithContent} defaultOpen={true} />,
    );
    const gridDiv = container.querySelector<HTMLElement>('[data-print-expand="true"]');
    expect(gridDiv).toHaveClass("grid-rows-[1fr]");
    expect(gridDiv).toHaveClass("motion-reduce:transition-none");
  });

  it("gridTemplateRows=0fr when collapsed (defaultOpen=false)", () => {
    const { container } = render(
      <ProductRowFixture report={reportWithContent} defaultOpen={false} />,
    );
    const gridDiv = container.querySelector<HTMLElement>('[data-print-expand="true"]');
    expect(gridDiv).toHaveClass("grid-rows-[0fr]");
  });
});

describe("ProductRow — accessible disclosure", () => {
  it("renders the product section as an h3 with the disclosure button inside", () => {
    render(<ProductRowFixture report={reportWithContent} />);

    const toggle = screen.getByRole("button", { name: /Product Alpha/ });
    expect(toggle.closest("h3")).not.toBeNull();
    expect(screen.getByRole("heading", { level: 3, name: /Product Alpha/ })).toContainElement(
      toggle,
    );
  });

  it("links the content toggle to a labelled region and makes collapsed content inert", () => {
    render(<ProductRowFixture report={reportWithContent} />);

    const toggle = screen.getByRole("button", { name: /Product Alpha/ });
    expect(toggle).toHaveAttribute("id", "report-product-p1-toggle");
    expect(toggle).toHaveAttribute("aria-controls", "report-product-p1-panel");
    expect(toggle).toHaveClass("motion-reduce:transition-none");

    const panel = screen.getByRole("region", { hidden: true });
    expect(panel).toHaveAttribute("id", "report-product-p1-panel");
    expect(panel).toHaveAttribute("aria-labelledby", "report-product-p1-toggle");
    expect(panel.firstElementChild).toHaveAttribute("inert");
    expect(panel.firstElementChild).toHaveAttribute("aria-hidden", "true");

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(panel.firstElementChild).not.toHaveAttribute("inert");
    expect(panel.firstElementChild).toHaveAttribute("aria-hidden", "false");
  });
});

describe("ProductRow — browser print", () => {
  it("marks the panel to print expanded and keeps the status", () => {
    const { container } = render(
      <ProductRowFixture report={reportWithContent} defaultOpen={false} />,
    );
    const panel = container.querySelector('[data-print-expand="true"]');
    expect(panel).not.toBeNull();
    expect(panel).toHaveClass("grid-rows-[0fr]");
    expect(screen.getByRole("button", { name: /Product Alpha/ })).toHaveAttribute(
      "data-print-content",
      "true",
    );
    expect(container.querySelector('[data-status-icon="true"]')).not.toBeNull();
  });
});

describe("ProductRow — a mark without a risk", () => {
  it.each([
    ["red", "Blocked status without a blocker"],
    ["yellow", "At-risk status without a risk"],
  ] as const)(
    "says the %s mark inside the section, not in the closed row",
    (unbackedMark, note) => {
      render(<ProductRowFixture report={makeReport({ unbackedMark })} defaultOpen />);

      expect(screen.getByRole("button", { name: /Product Alpha/ })).not.toHaveTextContent(note);
      expect(screen.getByRole("region")).toHaveTextContent(note);
    },
  );
});
