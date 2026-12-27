import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import { StatusOverviewUnitRow } from "./status-overview-row";

const unit: StatusOverviewUnit = {
  key: "activity:a1",
  id: "a1",
  kind: "activity",
  name: "Duty",
  historical: false,
  status: "on-track",
  stages: [],
  linkedProducts: [],
  columns: {
    lastWeek: { availability: "available", items: [] },
    priorCommitments: { availability: "available", items: [] },
    currentWeek: { availability: "available", items: [] },
    nextWeek: { availability: "available", items: [] },
  },
};

it("shows unavailable previous-week context once in the actual unit row", () => {
  const { container } = render(
    <StatusOverviewUnitRow
      unit={{
        ...unit,
        columns: {
          ...unit.columns,
          lastWeek: { availability: "unavailable", reason: "no_predecessor", items: [] },
        },
      }}
      periods={{
        previouslyPlanned: null,
        currentWeek: "31 Aug–6 Sep 2026",
        nextWeek: "7–13 Sep 2026",
      }}
      rows={[]}
      panelId="panel"
      healthPanelId="health"
      healthExpanded={false}
      onInspect={vi.fn()}
      onCloseHealth={vi.fn()}
      onAddItem={vi.fn()}
    />,
  );
  const lane = container.querySelector<HTMLElement>('[data-overview-lineage-lane="previous"]');
  if (!lane) throw new Error("Expected previous lane");
  expect(within(lane).getByText("Last week’s report isn’t available.")).toBeVisible();
  expect(screen.getAllByText("Last week’s report isn’t available.")).toHaveLength(1);
});

it("starts an entry in the selected Product and week", async () => {
  const user = userEvent.setup();
  const onAddItem = vi.fn();
  render(
    <StatusOverviewUnitRow
      unit={{ ...unit, kind: "product", key: "product:p1", id: "p1" }}
      rows={[]}

      panelId="panel"
      healthPanelId="health"
      healthExpanded={false}
      onInspect={vi.fn()}
      onCloseHealth={vi.fn()}
      onAddItem={onAddItem}
      ownedStageStarts={["Development", "Testing"]}
    />,
  );
  await user.type(
    screen.getByRole("textbox", {
      name: "Add what happened — Duty, This week",
    }),
    "A",
  );
  await user.type(
    screen.getByRole("textbox", {
      name: "Plan something — Duty, Next week",
    }),
    "A",
  );
  expect(onAddItem.mock.calls).toEqual([
    [
      {
        source: "current",
        unitKind: "product",
        unitId: "p1",
      },
      "A",
    ],
    [
      {
        source: "next",
        unitKind: "product",
        unitId: "p1",
      },
      "A",
    ],
  ]);
});

it("uses h3 for the unit group, h4 for the unit name and collapse after it in DOM order", () => {
  render(
    <StatusOverviewUnitRow
      unit={{ ...unit, kind: "product", key: "product:p1", id: "p1" }}
      rows={[]}
      panelId="panel"
      healthPanelId="health"
      healthExpanded={false}
      onInspect={vi.fn()}
      onCloseHealth={vi.fn()}
      onAddItem={vi.fn()}
      ownedStageStarts={["Development", "Testing"]}
    />,
  );
  const heading = screen.getByRole("heading", { level: 4, name: "Duty" });
  const collapse = screen.getByRole("button", { name: "Collapse Duty" });
  expect(collapse.className).not.toContain("order-last");
  expect(heading.compareDocumentPosition(collapse) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("does not show stage starts for activities, historical products, or absent ownership", () => {
  const props = {
    rows: [],

    panelId: "panel",
    healthPanelId: "health",
    healthExpanded: false,
    onInspect: vi.fn(),
    onCloseHealth: vi.fn(),
    onAddItem: vi.fn(),
  };
  const { rerender } = render(
    <StatusOverviewUnitRow {...props} unit={unit} ownedStageStarts={["Testing"]} />,
  );
  expect(screen.queryByRole("button", { name: /Testing/ })).not.toBeInTheDocument();
  rerender(
    <StatusOverviewUnitRow
      {...props}
      unit={{ ...unit, kind: "product", historical: true }}
      ownedStageStarts={["Testing"]}
    />,
  );
  expect(screen.queryByRole("button", { name: /Testing/ })).not.toBeInTheDocument();
  rerender(<StatusOverviewUnitRow {...props} unit={{ ...unit, kind: "product" }} />);
  expect(screen.queryByRole("button", { name: /Testing/ })).not.toBeInTheDocument();
});

it("offers one contextual action in each writable week even for an empty unit", async () => {
  const user = userEvent.setup();
  const onAddItem = vi.fn();
  render(
    <StatusOverviewUnitRow
      unit={unit}
      rows={[]}

      panelId="panel"
      healthPanelId="health"
      healthExpanded={false}
      onInspect={vi.fn()}
      onCloseHealth={vi.fn()}
      onAddItem={onAddItem}
      headerAction={<button>Other action</button>}
    />,
  );
  const article = screen.getByRole("article", { name: "Activity Duty" });
  const buttons = within(article).getAllByRole("textbox", {
    name: /^(Add what happened|Plan something)/,
  });
  expect(buttons).toHaveLength(2);
  expect(within(article).getByRole("button", { name: "Other action" })).toBeInTheDocument();
  expect(
    within(article).queryByRole("button", { name: /Add item.*Previously/ }),
  ).not.toBeInTheDocument();
  await user.type(
    within(article).getByRole("textbox", {
      name: "Add what happened — Duty, This week",
    }),
    "A",
  );
  await user.type(
    within(article).getByRole("textbox", {
      name: "Plan something — Duty, Next week",
    }),
    "A",
  );
  expect(onAddItem.mock.calls).toEqual([
    [{ source: "current", unitKind: "activity", unitId: "a1" }, "A"],
    [{ source: "next", unitKind: "activity", unitId: "a1" }, "A"],
  ]);
});

it("places the create editor only in its matching unit and week", () => {
  render(
    <StatusOverviewUnitRow
      unit={unit}
      rows={[]}

      panelId="panel"
      healthPanelId="health"
      healthExpanded={false}
      onInspect={vi.fn()}
      onCloseHealth={vi.fn()}
      onAddItem={vi.fn()}
      editorSlot={{
        mode: "create",
        unitKey: unit.key,
        source: "next",
        recordId: null,
        content: <div>Next composer</div>,
      }}
    />,
  );
  expect(screen.getByText("Next composer").closest("[data-overview-create-lane]")).toHaveAttribute(
    "data-overview-create-lane",
    "next",
  );
});

it("leaves an empty card off paper and prints a collapsed one open", async () => {
  const user = userEvent.setup();
  const props = {
    rows: [],
    panelId: "panel",
    healthPanelId: "health",
    healthExpanded: false,
    onInspect: vi.fn(),
    onCloseHealth: vi.fn(),
  };
  const { rerender } = render(<StatusOverviewUnitRow {...props} unit={unit} />);
  const card = screen.getByRole("article", { name: "Activity Duty" });
  expect(card).toHaveAttribute("data-print-empty", "true");

  rerender(
    <StatusOverviewUnitRow
      {...props}
      unit={{ ...unit, records: [{ key: "r1", kind: "risk", text: "Late", details: [] }] }}
    />,
  );
  expect(card).not.toHaveAttribute("data-print-empty");

  await user.click(within(card).getByRole("button", { name: "Collapse Duty" }));
  expect(document.getElementById("panel-body")).toHaveClass("hidden", "print:block");
});

it.each([
  [
    "an activity with only a note",
    { activityFields: { titleOverride: null, description: "Waiting", catalogueName: "Duty" } },
  ],
  ["an activity at risk", { status: "at-risk" }],
  ["a blocked activity", { status: "blocked" }],
  ["a product with only an unexplained mark", { kind: "product", unbackedMark: "yellow" }],
  // Table-driven case: the callback arguments follow the case-tuple positions.
] as const)("keeps %s on paper", (_case, facts) => {
  render(
    <StatusOverviewUnitRow
      unit={{ ...unit, ...facts }}
      rows={[]}
      panelId="panel"
      healthPanelId="health"
      healthExpanded={false}
      onInspect={vi.fn()}
      onCloseHealth={vi.fn()}
    />,
  );
  expect(screen.getByRole("article")).not.toHaveAttribute("data-print-empty");
});
