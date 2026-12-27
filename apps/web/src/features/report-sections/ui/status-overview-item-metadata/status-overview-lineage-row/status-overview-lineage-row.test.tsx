import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { LeadReviewFeedback } from "../../../../review";
import type { StatusOverviewLineageRow } from "../../../model/stage-ownership/status-overview-lineage";
import type { StatusOverviewItem } from "../../../model/status-overview-next-step/status-overview";
import { LineageRowList } from "./status-overview-lineage-row";

const periods = {
  previouslyPlanned: "24–30 Aug 2026",
  currentWeek: "31 Aug–6 Sep 2026",
  nextWeek: "7–13 Sep 2026",
};

function row(index: number, overrides: Partial<StatusOverviewItem> = {}): StatusOverviewLineageRow {
  const item: StatusOverviewItem = {
    key: `current:${String(index)}`,
    recordId: String(index),
    stableId: String(index),
    source: "current",
    editTarget: null,
    text: `Update ${String(index)}`,
    tag: "delivery",
    stageNames: ["Development"],
    pausedReason: null,
    resolution: null,
    outcomeHistory: [],
    comments: [],
    canResolve: false,
    canRestore: false,
    workflowStatus: "in_progress",
    continuity: null,
    ...overrides,
  };
  return {
    key: item.key,
    current: item,
    stableId: null,
    priorCommitment: null,
    answerState: null,
    last: null,
    next: null,
    previousParent: null,
  };
}

function Rows({
  rows = [row(1), row(2), row(3)],
  onAddItem,
}: {
  readonly rows?: readonly StatusOverviewLineageRow[];
  readonly onAddItem?: (target: {
    readonly source: "current" | "next";
    readonly unitKind: "product" | "activity";
    readonly unitId: string;
  }) => void;
}) {
  return (
    <LineageRowList
      rows={rows}

      editorSlot={undefined}
      handlers={{ onAddItem }}
    />
  );
}

describe("mobile lineage layout", () => {
  it("describes a closed empty week without suggesting future entries", () => {
    render(<LineageRowList rows={[]} editorSlot={undefined} handlers={{}} readOnly />);
    expect(screen.getByText("No entries")).toBeVisible();
  });
  it("anchors feedback only to the commented occurrence, not its derived Next projection", () => {
    const current = row(1);
    if (!current.current) throw new Error("Expected a current item");
    const comments = [
      {
        id: "comment-1",
        reviewerId: "head-1",
        reviewerName: "Head",
        text: "Clarify this update.",
        createdAt: new Date("2026-09-05T08:00:00Z"),
      },
    ];
    const { container } = render(
      <Rows
        rows={[
          {
            ...current,
            current: { ...current.current, comments },
            next: {
              ...current.current,
              source: "next",
              key: "next:1",
              comments: [],
            },
          },
        ]}
      />,
    );
    const targets = container.querySelectorAll('[id="review-record:item:1"]');
    expect(targets).toHaveLength(1);
    expect(targets[0]).toHaveAttribute("data-overview-item-preview");
    expect(targets[0]).toHaveAttribute("tabindex", "-1");
  });

  it("names each period once in the live lineage lanes", () => {
    const { container } = render(
      <LineageRowList rows={[row(1)]} periods={periods} editorSlot={undefined} handlers={{}} />,
    );
    for (const [selector, period] of [
      ['[data-overview-lineage-lane="previous"]', periods.previouslyPlanned],
      ['[data-overview-lineage-lane="current"]', periods.currentWeek],
      ['[data-overview-lineage-lane="next"]', periods.nextWeek],
    ] as const) {
      const lane = container.querySelector<HTMLElement>(selector);
      if (!lane) throw new Error(`Expected ${selector} lane`);
      expect(within(lane).getByText(`· ${period}`)).not.toHaveClass("sr-only");
      expect(screen.getAllByText(`· ${period}`)).toHaveLength(1);
    }
    expect(screen.queryByTestId("overview-mobile-periods")).not.toBeInTheDocument();
  });

  it("preserves missing previous-week context in the live lane once", () => {
    const { container } = render(
      <LineageRowList
        rows={[row(1)]}
        periods={{ ...periods, previouslyPlanned: null }}
        previousNotice="Last week’s report isn’t available."
        editorSlot={undefined}
        handlers={{}}
      />,
    );
    const lane = container.querySelector<HTMLElement>('[data-overview-lineage-lane="previous"]');
    if (!lane) throw new Error("Expected previous lane");
    expect(within(lane).getByText("Last week’s report isn’t available.")).toBeVisible();
    expect(screen.getAllByText("Last week’s report isn’t available.")).toHaveLength(1);
    expect(screen.queryByText(`· ${periods.previouslyPlanned}`)).not.toBeInTheDocument();
    expect(screen.getByText(`· ${periods.currentWeek}`)).toBeVisible();
    expect(screen.getByText(`· ${periods.nextWeek}`)).toBeVisible();
  });

  it("reveals a collapsed Previous row on mobile before focusing its record", async () => {
    const user = userEvent.setup();
    const current = row(3).current;
    if (!current) throw new Error("Expected an item");
    const comments = [
      {
        id: "note-1",
        reviewerId: "head-1",
        reviewerName: "Head",
        text: "Clarify the prior plan.",
        createdAt: new Date("2026-09-05T08:00:00Z"),
      },
    ];
    const previous = {
      ...current,
      source: "previous" as const,
      key: "previous:3",
      text: "Prior plan",
      comments,
    };
    function Harness() {
      const [expanded, setExpanded] = useState(false);
      return (
        <>
          <LeadReviewFeedback
            records={[
              {
                id: "3",
                kind: "item",
                text: "Prior plan",
                productName: "Product",
                comments,
              },
            ]}
          />
          <article>
            <div id="previous-rows" hidden={!expanded} inert={!expanded}>
              <LineageRowList
                rows={[
                  row(1),
                  row(2),
                  {
                    key: "previous:3",
                    stableId: null,
                    priorCommitment: null,
                    answerState: null,
                    last: previous,
                    current: null,
                    next: null,
                    previousParent: null,
                  },
                ]}

                editorSlot={undefined}
                handlers={{}}
              />
            </div>
            <button
              aria-expanded={expanded}
              aria-controls="previous-rows"
              onClick={() => {
                setExpanded(!expanded);
              }}
            >
              Show previous rows
            </button>
          </article>
        </>
      );
    }
    render(<Harness />);
    const prior = screen.getByText("Prior plan", { selector: "span" });
    expect(prior.closest("[inert]")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "Show previous rows" }));
    expect(prior.closest("[inert]")).toBeNull();
    expect(prior.closest("button")).toBeNull();
  });

  it("renders a stacked numbered week section without duplicate period text when periods are omitted", () => {
    const { container } = render(<Rows />);
    const lane = container.querySelector<HTMLElement>('[data-overview-lineage-lane="current"]');
    if (!lane) throw new Error("Expected current lane");
    expect(lane).toHaveAttribute("aria-labelledby", "status-overview-current-week-heading");
    expect(within(lane).getByText("1.")).toBeInTheDocument();
    expect(within(lane).getByText("2.")).toBeInTheDocument();
    expect(within(lane).getByText("3.")).toBeInTheDocument();
    for (const period of Object.values(periods)) {
      expect(screen.queryByText(period)).not.toBeInTheDocument();
    }
  });

  it("shows one empty-period hint per stacked week section instead of per-row empty half-cells", () => {
    const { container } = render(<Rows />);
    expect(screen.queryByText("No items yet")).toBeNull();
    expect(container.querySelectorAll(".overview-empty-lane")).toHaveLength(0);
    const items = container.querySelectorAll("li");
    expect(items[2]).not.toHaveAttribute("hidden");
    expect(items[2]).not.toHaveAttribute("inert");
    const prevLane = container.querySelector<HTMLElement>(
      '[data-overview-lineage-lane="previous"]',
    );
    if (!prevLane) throw new Error("Expected previous lane");
    expect(within(prevLane).getByText("No update last week.")).toBeInTheDocument();
  });

  it("does not claim missing periods when all three occurrences exist", () => {
    const current = row(1);
    render(<Rows rows={[{ ...current, last: current.current, next: current.current }]} />);
    expect(
      screen.queryByText(/No update (?:last|this) week\.|Nothing planned\./),
    ).not.toBeInTheDocument();
  });
});

describe("timeline lanes", () => {
  function lane(container: HTMLElement, source: string): HTMLElement {
    const element = [
      ...container.querySelectorAll<HTMLElement>("[data-overview-lineage-lane]"),
    ].find((candidate) => candidate.dataset.overviewLineageLane === source);
    if (!element) throw new Error(`Expected a ${source} lane`);
    return element;
  }

  it("offers no creation control in any lane, even with an add handler", () => {
    const { container } = render(
      <Rows rows={[row(1, { text: "Ship the importer" })]} onAddItem={vi.fn()} />,
    );

    // The unit header's Add item is the only creation entry point.
    for (const source of ["previous", "current", "next"]) {
      expect(
        within(lane(container, source)).queryByRole("button", {
          name: /^Add /,
        }),
      ).not.toBeInTheDocument();
    }
    expect(container.querySelectorAll("[data-overview-create-origin]")).toHaveLength(0);
  });

  it("heads each stacked week section with its short week name", () => {
    const { container } = render(<Rows />);

    for (const [source, short, full] of [
      ["previous", "Last", "Last week"],
      ["current", "This", "This week"],
      ["next", "Next", "Next week"],
    ] as const) {
      expect(within(lane(container, source)).getByText(short)).toBeInTheDocument();
      expect(within(lane(container, source)).queryByText(full)).not.toBeInTheDocument();
    }
  });

  it("shows a concise empty notice inside an empty stacked week section without placeholder dashes", () => {
    const { container } = render(<Rows onAddItem={vi.fn()} />);
    const nextLane = lane(container, "next");

    expect(within(nextLane).queryByText("—")).toBeNull();
    expect(within(nextLane).getByText("Nothing planned.")).toBeInTheDocument();
  });

  it("stacks the three week sections vertically with top dividers except on the first section", () => {
    const { container } = render(<Rows rows={[row(1), row(2)]} />);
    const lanes = container.querySelectorAll("[data-overview-lineage-lane]");
    expect(lanes).toHaveLength(3);
    expect(lanes[0]).toHaveClass("first:border-t-0");
    expect(lanes[1]).toHaveClass("border-t");
    expect(lanes[2]).toHaveClass("border-t");

    const currentLane = lane(container, "current");
    const list = currentLane.querySelector("ol");
    expect(list).not.toHaveClass("divide-y");
    const items = currentLane.querySelectorAll("[data-testid=overview-lineage-row]");
    expect(items).toHaveLength(2);
    for (const item of items) {
      expect(item).toHaveClass(
        "border-t",
        "border-[var(--color-border-subtle)]",
        "first:border-t-0",
      );
    }
    expect(within(currentLane).getByText("1.")).toHaveClass(
      "inline-flex",
      "min-h-[var(--touch-target-min)]",
      "items-center",
    );
  });

  it("orders and numbers Last week, This week, and Next week independently by priorityRank then stableId", () => {
    const first = row(1, { stableId: "a-stable", text: "Alpha current", priorityRank: null });
    const second = row(2, { stableId: "b-stable", text: "Beta current", priorityRank: 1 });
    if (!first.current || !second.current) throw new Error("Expected current items");
    const { container } = render(
      <Rows
        rows={[
          {
            ...first,
            stableId: "a-stable",
            last: {
              ...first.current,
              source: "previous",
              key: "previous:a",
              text: "Alpha last",
              priorityRank: 1,
            },
            next: {
              ...first.current,
              source: "next",
              key: "next:a",
              text: "Alpha next",
              priorityRank: 2,
            },
          },
          {
            ...second,
            stableId: "b-stable",
            last: {
              ...second.current,
              source: "previous",
              key: "previous:b",
              text: "Beta last",
              priorityRank: null,
            },
            next: {
              ...second.current,
              source: "next",
              key: "next:b",
              text: "Beta next",
              priorityRank: 1,
            },
          },
        ]}
      />,
    );

    const textsInLane = (source: string) =>
      [...lane(container, source).querySelectorAll("[data-testid=overview-lineage-row]")].map(
        (li) => li.textContent,
      );

    expect(textsInLane("previous")[0]).toContain("1.");
    expect(textsInLane("previous")[0]).toContain("Alpha last");
    expect(textsInLane("previous")[1]).toContain("2.");
    expect(textsInLane("previous")[1]).toContain("Beta last");

    expect(textsInLane("current")[0]).toContain("1.");
    expect(textsInLane("current")[0]).toContain("Beta current");
    expect(textsInLane("current")[1]).toContain("2.");
    expect(textsInLane("current")[1]).toContain("Alpha current");

    expect(textsInLane("next")[0]).toContain("1.");
    expect(textsInLane("next")[0]).toContain("Beta next");
    expect(textsInLane("next")[1]).toContain("2.");
    expect(textsInLane("next")[1]).toContain("Alpha next");
  });
});
