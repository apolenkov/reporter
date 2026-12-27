// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import { WeekStatusMark } from "./week-status-mark";
import { WeekUnitHeader } from "./week-unit-header";

function unit(overrides: Partial<StatusOverviewUnit> = {}): StatusOverviewUnit {
  return {
    key: "product:product-1",
    id: "product-1",
    kind: "product",
    name: "Billing",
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
    ...overrides,
  };
}

function renderHeader(value: StatusOverviewUnit) {
  return render(
    <WeekUnitHeader
      unit={value}
      health={undefined}
      healthExpanded={false}
      healthPanelId="health"
      onInspect={vi.fn()}
      headerAction={undefined}
      controls={null}
    />,
  );
}

describe("week-page unit header", () => {
  it.each([
    ["blocked", "Blocked"],
    ["at-risk", "At risk"],
    ["on-track", "On track"],
    ["empty", "No status"],
  ] as const)("says the %s status in words", (status, word) => {
    render(<WeekStatusMark status={status} />);
    expect(screen.getByText(word)).toBeInTheDocument();
  });

  it("shows a mark without a risk that is worse than the counted status", () => {
    render(<WeekStatusMark status="on-track" unbackedMark="yellow" />);
    expect(screen.getByText("At risk, no risk given")).not.toHaveClass("sr-only");
    expect(screen.queryByText("On track")).toBeNull();
  });

  it.each([
    ["at-risk", "At risk"],
    ["blocked", "Blocked"],
  ] as const)("keeps the %s status and only reads out a mark that is no worse", (status, word) => {
    render(<WeekStatusMark status={status} unbackedMark="yellow" />);
    expect(screen.getByText(word)).toBeInTheDocument();
    expect(screen.getByText("At risk, no risk given")).toHaveClass("sr-only");
  });

  it("names the word of a stage only when it is off its schedule", () => {
    renderHeader(
      unit({
        stages: [
          { name: "Design", status: "on-track" },
          { name: "Testing", status: "blocked" },
        ],
      }),
    );
    expect(within(screen.getByText(/^Design/u)).getByText(/On track/u)).toHaveClass("sr-only");
    expect(within(screen.getByText(/^Testing/u)).getByText(/Blocked/u)).not.toHaveClass("sr-only");
  });

  it("keeps the description in the health details instead of above the columns", () => {
    render(
      <WeekUnitHeader
        unit={unit({
          activityFields: {
            titleOverride: null,
            description: "Move the archive",
            catalogueName: "Billing",
          },
        })}
        health={{
          key: "product:product-1",
          name: "Billing",
          kind: "product",
          status: "on-track",
          unbackedMark: null,
          stages: [],
          missingStages: [],
          risks: [],
          historical: false,
        }}
        healthExpanded={false}
        healthPanelId="health"
        onInspect={vi.fn()}
        headerAction={undefined}
        controls={null}
      />,
    );
    expect(screen.queryByText("Move the archive")).toBeNull();
  });

  it("puts a reader's count beside the status on a phone, not beside the name", () => {
    render(
      <WeekUnitHeader
        unit={unit()}
        healthExpanded={false}
        healthPanelId="health"
        onInspect={vi.fn()}
        readOnly
        controls={<button type="button">2 decisions</button>}
      />,
    );
    expect(screen.getByRole("button", { name: "2 decisions" }).parentElement).toHaveClass(
      "max-md:contents",
    );
  });

  it("keeps an archived mark and linked products in reach", () => {
    renderHeader(unit({ historical: true, linkedProducts: ["Payments"] }));
    expect(screen.getByRole("heading", { name: "Billing" })).toBeInTheDocument();
    expect(screen.getByText("Historical")).toBeInTheDocument();
    expect(screen.getByText(/Payments/u)).toBeInTheDocument();
  });
});
