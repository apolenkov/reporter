// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import type { StatusOverviewItem } from "../../model/status-overview-next-step/status-overview";
import { StatusOverview } from "../status-overview/status-overview";
import { StatusOverviewItemPreview } from "../status-overview-item-metadata/status-overview-item-preview";
import { model, overviewItem } from "../status-overview-status-input/status-overview.fixtures";
import { OverviewLayoutContext } from "./overview-layout-context";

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
    expect(columns?.closest("[data-lead-card]")).toBeInTheDocument();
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

  it("shows each assigned stage once inside the title with one spoken description", () => {
    const item = { ...overviewItem(1), stageNames: ["Development", "Testing", "Development"] };
    render(
      <OverviewLayoutContext.Provider value="week-page">
        <StatusOverviewItemPreview item={item} onEditItem={vi.fn()} />
      </OverviewLayoutContext.Provider>,
    );
    const title = screen.getByRole("button", { name: "Work item 1: Edit text, This week" });
    expect(title).toHaveAccessibleDescription("Development, Testing");
    expect(within(title).queryByRole("img")).toBeNull();
    const text = within(title).getByText(item.text);
    expect(Array.from(text.querySelectorAll("svg title"), (node) => node.textContent)).toEqual([
      "Development",
      "Testing",
    ]);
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
    const priority = screen.getAllByText("\u2060Priority");
    expect(priority).toHaveLength(1);
    expect(screen.getByText(longText)).toContainElement(priority[0] ?? null);
    expect(
      screen.getByRole("button", { name: `${longText}, Priority: Edit text, This week` }),
    ).toBeVisible();
  });

  it("keeps the title and reason together before the actions, even on a phone", () => {
    const paused = {
      ...overviewItem(1),
      workflowStatus: "paused" as const,
      pausedReason: "Waiting for approval",
    };
    renderWeek([paused]);
    const title = screen.getByText(paused.text);
    const note = screen.getByText(paused.pausedReason);
    const grid = title.closest(".week-record-row")?.firstElementChild;
    expect(grid).toHaveClass("gap-2", "@xl/record:grid-cols-[minmax(0,1fr)_auto]");
    expect(grid?.firstElementChild).toContainElement(title);
    expect(grid?.firstElementChild).toContainElement(note);
    expect(note.parentElement).toHaveClass("week-record-copy");
    expect(grid?.lastElementChild).toHaveClass("week-record-actions");
    expect(note).toHaveClass("text-muted-foreground");
  });

  it("uses the aligned text column for the plain title of a previous plan", () => {
    const item: StatusOverviewItem = {
      ...overviewItem(1),
      source: "previous",
      editTarget: null,
      continuity: null,
      verdict: "pending",
    };
    render(
      <OverviewLayoutContext value="week-page">
        <StatusOverviewItemPreview item={item} />
      </OverviewLayoutContext>,
    );
    const title = screen.getByText(item.text);
    expect(title.closest(".week-record-copy > span:not(.sr-only)")).toBeInTheDocument();
    expect(title.closest("button")).toBeNull();
  });

  it("leaves read-only weeks outside the editing surface", () => {
    render(<StatusOverview variant="week-page" model={model} />);
    expect(document.querySelector("[data-lead-card]")).toBeNull();
  });

  it("keeps the classic layout without a variant", () => {
    render(<StatusOverview model={model} />);
    expect(document.querySelector(".overview-week-columns")).toBeNull();
    expect(screen.getByTestId("status-overview")).not.toHaveAttribute("data-overview-variant");
  });

  it("keeps the priority signature whole with its joiner beside the text", () => {
    const item = { ...overviewItem(1), priorityRank: 2 };
    renderWeek([item]);
    const signature = screen.getByText("\u2060Priority");
    expect(signature.textContent).toBe("\u2060Priority");
    expect(signature).toHaveClass("whitespace-nowrap", "ps-2");
    const holder = signature.parentElement;
    expect(holder).toHaveClass("whitespace-pre-wrap", "wrap-anywhere");
    expect(holder?.textContent).toBe(`${item.text}\u2060Priority`);
  });
});
