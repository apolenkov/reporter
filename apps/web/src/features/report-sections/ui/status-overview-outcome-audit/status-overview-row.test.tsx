import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";

import {
  makeProjectFixture,
  makeReportSectionFixture,
} from "../../../../test-utils/report-section-fixtures";
import {
  projectStatusOverview,
  type StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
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

it.each([
  ["no_predecessor", "Предыдущего отчётного периода нет."],
  ["section_unavailable", "Принятого отчёта за прошлую неделю нет или он вам недоступен."],
  ["invalid_published_snapshot", "Не удалось прочитать опубликованный отчёт за прошлую неделю."],
] as const)("explains the empty week using its projected reason: %s", (reason, message) => {
  const section = makeReportSectionFixture({ projects: [makeProjectFixture()] });
  const { units } = projectStatusOverview(
    {
      current: {
        section,
        reportId: section.reportId,
        periodStart: new Date("2026-10-19"),
        periodEnd: new Date("2026-10-25"),
      },
      predecessor:
        reason === "no_predecessor"
          ? { availability: "unavailable", reason }
          : {
              availability: "unavailable",
              reason,
              reportId: "10000000-0000-4000-8000-000000000007",
              periodStart: new Date("2026-10-12"),
              periodEnd: new Date("2026-10-18"),
            },
    },
    { locale: "ru" },
  );
  const [project] = units;
  if (!project) throw new Error("Expected the current project");
  render(
    <StatusOverviewUnitRow
      unit={project}
      rows={[]}
      onAddItem={vi.fn()}
      ownedStageStarts={["Development"]}
      panelId="panel"
      healthPanelId="health"
      healthExpanded={false}
      onInspect={vi.fn()}
      onCloseHealth={vi.fn()}
    />,
  );
  expect(screen.getByText(message)).toBeVisible();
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
