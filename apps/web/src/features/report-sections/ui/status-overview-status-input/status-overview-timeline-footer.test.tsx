import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { showOnPhone } from "../../../../shared/hooks/viewport/show-on-phone.test-support";
import type {
  StatusOverviewItem,
  StatusOverviewUnit,
} from "../../model/status-overview-next-step/status-overview";
import {
  OverviewEntryContext,
  UnitEntryInput,
} from "../overview-record-context/overview-entry-input";
import { OverviewLayoutContext } from "../week-page/overview-layout-context";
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
    const hint = screen.getByText("Add at least one entry to “Incident duty” for this week.");
    expect(hint).toBeVisible();
    expect(screen.getAllByRole("textbox")[0]).toHaveAttribute("aria-describedby", hint.id);
    expect(screen.queryByRole("button", { name: /Planning/ })).toBeNull();
  });
});

it.each([
  overviewUnit(),
  overviewUnit({ kind: "product", key: "product:p1", id: "p1", unstaged: true }),
])("offers one quiet entry line for each editable week of $key", (unit) => {
  render(<StatusOverviewTimelineFooter unit={unit} ownedStageStarts={[]} onAddItem={vi.fn()} />);
  expect(screen.getByPlaceholderText("+ What happened this week")).toBeVisible();
  expect(screen.getByPlaceholderText("+ Plan for next week")).toBeVisible();
});

it.each([{}, { unstaged: false }, { unstaged: true, historical: true }])(
  "keeps both weeks closed without current unstaged eligibility: %o",
  (facts) => {
    const unit = overviewUnit({ kind: "product", key: "product:p1", id: "p1", ...facts });
    render(<StatusOverviewTimelineFooter unit={unit} ownedStageStarts={[]} onAddItem={vi.fn()} />);
    expect(screen.queryByRole("textbox")).toBeNull();
  },
);

describe("pasted-line de-duplication", () => {
  it("writes the whole block immediately, including matches", () => {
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
    expect(onPasteLines).toHaveBeenCalledWith(
      expect.anything(),
      ["SHIP  importer", "Fix flaky test"],
      2,
    );
  });

  it("includes a line that repeats another line of the same paste", () => {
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
    expect(onPasteLines).toHaveBeenCalledWith(
      expect.anything(),
      ["Fix flaky test", "fix FLAKY test"],
      2,
    );
  });
});

function RefusedEntry() {
  const [text, setText] = useState("");
  const add = () => false;
  return (
    <OverviewEntryContext.Provider
      value={{
        read: () => ({ value: text, busy: false }),
        paste: vi.fn(),
        edit: (_, value) => {
          if (!add()) setText(value);
        },
      }}
    >
      <UnitEntryInput unit={overviewUnit()} source="current" onAddItem={add} />
    </OverviewEntryContext.Provider>
  );
}

it("retains a refused first character and a refused single-line paste", async () => {
  const user = userEvent.setup();
  render(<RefusedEntry />);
  const field = screen.getByRole("textbox");
  await user.type(field, "X");
  expect(field).toHaveValue("X");
  await user.clear(field);
  await user.paste("One line");
  expect(field).toHaveValue("One line");
});

it("focuses the empty phone input and sends the buffered entry with plus", async () => {
  showOnPhone();
  try {
    const paste = vi.fn();
    const user = userEvent.setup();
    function BufferedEntry() {
      const [value, setValue] = useState("");
      const entry = {
        read: () => ({ value, busy: false }),
        edit: (_target: unknown, text: string) => {
          setValue(text);
        },
        paste,
      };
      return (
        <OverviewLayoutContext.Provider value="week-page">
          <OverviewEntryContext.Provider value={entry}>
            <UnitEntryInput unit={overviewUnit()} source="current" onAddItem={vi.fn()} />
          </OverviewEntryContext.Provider>
        </OverviewLayoutContext.Provider>
      );
    }
    render(<BufferedEntry />);
    const plus = screen.getByRole("button", { name: "Add an entry, this week" });
    await user.click(plus);
    expect(screen.getByRole("textbox")).toHaveFocus();
    expect(paste).not.toHaveBeenCalled();
    await user.keyboard("Update");
    await user.click(plus);
    expect(paste).toHaveBeenCalledExactlyOnceWith(
      { source: "current", unitKind: "activity", unitId: "activity-1" },
      "Update",
      ["Update"],
    );
  } finally {
    vi.unstubAllGlobals();
  }
});
