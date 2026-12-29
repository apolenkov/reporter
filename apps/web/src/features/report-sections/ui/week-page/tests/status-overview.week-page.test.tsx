// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { StatusOverviewUnit } from "../../../model/status-overview-next-step/status-overview";
import { StatusOverview } from "../../status-overview/status-overview";
import { model } from "../../status-overview-status-input/status-overview.fixtures";

function renderUnits(units: readonly StatusOverviewUnit[]) {
  return render(<StatusOverview variant="week-page" editable model={{ ...model, units }} />);
}

function products(count: number): StatusOverviewUnit[] {
  const [base] = model.units;
  if (!base) throw new Error("Expected one unit");
  return Array.from({ length: count }, (_, index) => ({
    ...base,
    key: `product:${String(index)}`,
    id: String(index),
    kind: "product",
    name: `Product ${String(index)}`,
  }));
}

describe("week-page overview", () => {
  it("starts both weeks only for the live unstaged product when no stages are owned", async () => {
    const user = userEvent.setup();
    const onAddItem = vi.fn();
    const [live, past, other] = products(3);
    if (!live || !past || !other) throw new Error("Expected three products");
    const units: StatusOverviewUnit[] = [
      {
        ...live,
        unstaged: true,
        columns: { ...live.columns, currentWeek: { availability: "available", items: [] } },
      },
      { ...past, historical: true, unstaged: true },
      { ...other, stages: [{ name: "Testing", status: "on-track" }] },
    ];
    render(
      <StatusOverview
        variant="week-page"
        editable
        model={{ ...model, units }}
        ownedStageStartsForProduct={() => []}
        onAddItem={onAddItem}
      />,
    );

    expect(
      screen.getAllByRole("textbox", { name: /Add what happened|Plan something/ }),
    ).toHaveLength(2);
    await user.type(
      screen.getByRole("textbox", { name: "Add what happened — Product 0, This week" }),
      "A",
    );
    await user.type(
      screen.getByRole("textbox", { name: "Plan something — Product 0, Next week" }),
      "B",
    );
    expect(onAddItem.mock.calls).toEqual([
      [{ source: "current", unitKind: "product", unitId: live.id }, "A"],
      [{ source: "next", unitKind: "product", unitId: live.id }, "B"],
    ]);
  });

  it("tells the editing lead who has to act when no unit is assigned", () => {
    renderUnits([]);
    expect(screen.getByText("No report objects are assigned to you yet")).toBeVisible();
    expect(screen.getByText(/^Ask an administrator to assign you/u)).toBeVisible();
  });

  it("keeps the order of twenty products and appends activities without a divider", () => {
    const [activity] = model.units;
    if (!activity) throw new Error("Expected one unit");
    renderUnits([activity, ...products(20)]);
    expect(screen.getAllByRole("article")).toHaveLength(21);
    expect(screen.getAllByRole("article")[19]).toHaveAccessibleName(/Product 19/u);
    expect(screen.queryByRole("heading", { name: "Products" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Activities" })).toBeNull();
  });

  it("keeps inspection on the card and ends the read-only week with visible stages", async () => {
    const user = userEvent.setup();
    render(
      <StatusOverview
        variant="week-page"
        model={model}
        health={{
          total: 1,
          blocked: 1,
          atRisk: 0,
          missing: 0,
          marked: 0,
          units: [
            {
              key: "activity:activity-1",
              name: "Incident duty",
              kind: "activity",
              status: "blocked",
              unbackedMark: null,
              historical: false,
              stages: [],
              missingStages: [],
              risks: [],
            },
          ],
        }}
      />,
    );

    expect(screen.queryByText("Report status")).toBeNull();
    expect(screen.queryByRole("button", { name: "Stage legend" })).toBeNull();
    const legend = screen.getByRole("group", { name: "Stage legend" });
    expect(legend).toBeVisible();
    expect(within(legend).getAllByRole("img")).toHaveLength(7);
    expect(within(legend).getByText("Planning", { selector: "span" })).toBeVisible();
    expect(screen.getByText(/^Prior plan:/u)).toBeVisible();
    expect(screen.getByTestId("status-overview").lastElementChild?.lastElementChild).toBe(legend);

    const opener = within(screen.getByRole("article")).getByRole("button", {
      name: "Incident duty",
    });
    await user.click(opener);
    expect(screen.getByRole("region", { name: "Status for Incident duty" })).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(opener).toHaveFocus();
  });

  it("ends with cards without report notes", () => {
    renderUnits(products(1));
    expect(screen.getByRole("article")).toBeVisible();
    expect(screen.queryByText(/^Prior plan:/u)).toBeNull();
    expect(screen.queryByRole("group", { name: "Stage legend" })).toBeNull();
    expect(screen.queryByText(/Stage legend/iu)).toBeNull();
  });
});
