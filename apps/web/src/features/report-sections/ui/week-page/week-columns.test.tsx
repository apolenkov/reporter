// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { StatusOverview } from "../status-overview/status-overview";
import { model, overviewItem } from "../status-overview-status-input/status-overview.fixtures";

const longText = "A very long update ".repeat(20).trim();

function renderWeek(items: readonly StatusOverviewItem[], onPasteLines = vi.fn()) {
  const [base] = model.units;
  if (!base) throw new Error("Expected one unit");
  const onAddItem = vi.fn();
  render(
    <StatusOverview
      variant="week-page"
      editable
      onEditItemText={vi.fn()}
      hidePreviousColumn
      onAddItem={onAddItem}
      onPasteLines={onPasteLines}
      model={{
        ...model,
        units: [
          {
            ...base,
            columns: { ...base.columns, currentWeek: { availability: "available", items } },
          },
        ],
      }}
    />,
  );
  return { onAddItem, name: base.name };
}

describe("week-page columns", () => {
  it("gives each week its title, rows and field", () => {
    const { name } = renderWeek([overviewItem(1)]);
    const text = document.querySelector('.overview-record-trigger[data-editable="true"] > span');
    expect(text).toBeInTheDocument();
    expect(text).not.toHaveClass("decoration-transparent!");
    const columns = document.querySelector(".overview-week-columns");
    expect(columns?.children).toHaveLength(2);
    expect(screen.getByText("This week", { selector: "p" })).toBeInTheDocument();
    expect(screen.getByText("Next week", { selector: "p" })).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: `Add what happened — ${name}, This week` }),
    ).toHaveAttribute("placeholder", "What got done?");
    expect(
      screen.getByRole("textbox", { name: `Plan something — ${name}, Next week` }),
    ).toHaveAttribute("placeholder", "What is planned?");
  });

  it("starts a record from typing and splits pasted lines", async () => {
    const user = userEvent.setup();
    const onPasteLines = vi.fn();
    const { onAddItem, name } = renderWeek([], onPasteLines);
    const field = screen.getByRole("textbox", { name: `Add what happened — ${name}, This week` });
    await user.type(field, "D");
    expect(onAddItem).toHaveBeenCalled();
    fireEvent.paste(field, { clipboardData: { getData: () => "one\ntwo" } });
    expect(onPasteLines).toHaveBeenCalledWith(expect.anything(), ["one", "two"], 2);
  });

  it("shows the priority as quiet text and keeps long text whole", () => {
    renderWeek([{ ...overviewItem(1), text: longText, priorityRank: 2 }, overviewItem(2)]);
    expect(screen.getByText(longText)).not.toHaveClass("truncate");
    expect(screen.getAllByText(/^Priority /u)).toHaveLength(1);
  });

  it("keeps the classic layout without a variant", () => {
    render(<StatusOverview model={model} />);
    expect(document.querySelector(".overview-week-columns")).toBeNull();
    expect(screen.getByTestId("status-overview")).not.toHaveAttribute("data-overview-variant");
  });
});
