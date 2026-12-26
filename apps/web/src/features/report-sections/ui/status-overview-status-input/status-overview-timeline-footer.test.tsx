import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type {
  StatusOverviewItem,
  StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
import { UnitEntryInput } from "../overview-record-context/overview-entry-input";
import { StatusOverviewTimelineFooter } from "./status-overview-timeline-footer";

function overviewUnit(overrides: Partial<StatusOverviewUnit> = {}): StatusOverviewUnit {
  return {
    key: "activity:activity-1",
    id: "activity-1",
    kind: "activity",
    name: "Incident duty",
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

describe("unit creation controls", () => {
  it("targets the selected Current week", async () => {
    const user = userEvent.setup();
    const onAddItem = vi.fn();
    render(<UnitEntryInput unit={overviewUnit()} source="current" onAddItem={onAddItem} />);

    const add = screen.getByRole("textbox", {
      name: "Add what happened — Incident duty, This week",
    });
    expect(add).toHaveAttribute("data-overview-focus", "add:activity:activity-1");
    expect(add).toHaveClass("min-h-11");
    expect(add).toHaveClass("min-w-11");
    expect(add).toHaveClass("text-base", "md:text-sm");
    expect(add).not.toHaveClass("opacity-0");
    // A visible label, so the one creation entry reads without hovering.
    expect(add).toHaveAttribute("placeholder", "+ What happened this week");

    await user.type(add, "A");
    expect(onAddItem).toHaveBeenCalledWith(
      {
        source: "current",
        unitKind: "activity",
        unitId: "activity-1",
      },
      "A",
    );
  });

  it("offers no creation control for a historical unit", () => {
    const onAddItem = vi.fn();
    render(
      <UnitEntryInput
        unit={overviewUnit({ historical: true })}
        source="current"
        onAddItem={onAddItem}
      />,
    );

    expect(
      screen.queryByRole("textbox", {
        name: "Add what happened — Incident duty, This week",
      }),
    ).not.toBeInTheDocument();
  });

  it("puts the stage selector inside the entry and marks a missing current update", () => {
    render(
      <StatusOverviewTimelineFooter
        unit={overviewUnit({ kind: "product" })}
        onAddItem={vi.fn()}
        ownedStageStarts={["Planning", "Testing"]}
      />,
    );
    expect(screen.getAllByRole("textbox")).toHaveLength(2);
    const hint = screen.getByText(
      "Add at least one item for this week to Incident duty before submitting.",
    );
    expect(hint).toBeVisible();
    expect(screen.getAllByRole("textbox")[0]).toHaveAttribute("aria-describedby", hint.id);
    expect(screen.queryByRole("button", { name: /Planning/ })).toBeNull();
  });
});

it("offers one quiet entry line for each editable week", () => {
  render(<StatusOverviewTimelineFooter unit={overviewUnit()} onAddItem={vi.fn()} />);
  expect(screen.getByPlaceholderText("+ What happened this week")).toBeVisible();
  expect(screen.getByPlaceholderText("+ Plan for next week")).toBeVisible();
});

describe("pasted-line de-duplication", () => {
  it("warns and writes the whole block only on Add anyway", async () => {
    const user = userEvent.setup();
    const onPasteLines = vi.fn();
    const unit = overviewUnit({
      columns: {
        lastWeek: { availability: "available", items: [] },
        priorCommitments: { availability: "available", items: [] },
        currentWeek: {
          availability: "available",
          items: [{ text: "Ship importer" } as unknown as StatusOverviewItem],
        },
        nextWeek: { availability: "available", items: [] },
      },
    });
    render(
      <UnitEntryInput
        unit={unit}
        source="current"
        onAddItem={vi.fn()}
        onPasteLines={onPasteLines}
      />,
    );
    const field = screen.getByRole("textbox", {
      name: "Add what happened — Incident duty, This week",
    });

    fireEvent.paste(field, { clipboardData: { getData: () => "SHIP  importer\nFix flaky test" } });
    expect(onPasteLines).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "This record already exists for this week.",
    );

    await user.click(screen.getByRole("button", { name: "Add anyway" }));
    expect(onPasteLines).toHaveBeenCalledWith(
      expect.anything(),
      ["SHIP  importer", "Fix flaky test"],
      2,
    );
  });

  it("keeps every pasted line in the field when the lead declines", () => {
    const onPasteLines = vi.fn();
    const unit = overviewUnit({
      columns: {
        lastWeek: { availability: "available", items: [] },
        priorCommitments: { availability: "available", items: [] },
        currentWeek: {
          availability: "available",
          items: [{ text: "Ship importer" } as unknown as StatusOverviewItem],
        },
        nextWeek: { availability: "available", items: [] },
      },
    });
    render(
      <UnitEntryInput
        unit={unit}
        source="current"
        onAddItem={vi.fn()}
        onPasteLines={onPasteLines}
      />,
    );
    const field = screen.getByRole("textbox", {
      name: "Add what happened — Incident duty, This week",
    });

    fireEvent.paste(field, { clipboardData: { getData: () => "SHIP  importer\nFix flaky test" } });
    screen.getByRole("status");
    fireEvent.click(screen.getByRole("button", { name: /Cancel|Discard/ }));

    expect(onPasteLines).not.toHaveBeenCalled();
    expect(field).toHaveValue("SHIP  importer\nFix flaky test");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("counts a line that repeats another line of the same paste", () => {
    const onPasteLines = vi.fn();
    render(
      <UnitEntryInput
        unit={overviewUnit()}
        source="current"
        onAddItem={vi.fn()}
        onPasteLines={onPasteLines}
      />,
    );
    const field = screen.getByRole("textbox", {
      name: "Add what happened — Incident duty, This week",
    });

    fireEvent.paste(field, { clipboardData: { getData: () => "Fix flaky test\nfix FLAKY test" } });
    expect(onPasteLines).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});
