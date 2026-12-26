// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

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
  it("tells the editing lead who has to act when no unit is assigned", () => {
    renderUnits([]);
    expect(screen.getByText("No products or activities are assigned to you")).toBeVisible();
    expect(screen.getByText(/^Ask an administrator to assign you/u)).toBeVisible();
  });

  it("keeps the order of twenty products and titles directions beside them", () => {
    const [activity] = model.units;
    if (!activity) throw new Error("Expected one unit");
    renderUnits([...products(20), activity]);
    expect(screen.getAllByRole("article")).toHaveLength(21);
    expect(screen.getAllByRole("article")[19]).toHaveAccessibleName(/Product 19/u);
    expect(screen.getByRole("heading", { name: "Products" })).toHaveClass("sr-only");
    expect(screen.getByRole("heading", { name: "Activities" })).not.toHaveClass("sr-only");
  });

  it("puts the report-wide notes after the cards", () => {
    renderUnits(products(1));
    const card = screen.getByRole("article");
    const source = screen.getByText(/^Prior plan:/u);
    expect(card.compareDocumentPosition(source)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
