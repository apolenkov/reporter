import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, it, vi } from "vitest";

import { OverviewWeekGrid } from "./overview-week-grid";

afterEach(() => vi.unstubAllGlobals());

function stubResizeWidth() {
  let resize: ResizeObserverCallback | undefined;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: ResizeObserverCallback) {
        resize = callback;
      }
      observe = vi.fn();
      disconnect = vi.fn();
    },
  );
  return (value: number) =>
    act(() =>
      resize?.([{ contentRect: { width: value } }] as ResizeObserverEntry[], {} as ResizeObserver),
    );
}

it("switches at the table width and retains the selected week across resize", async () => {
  const width = stubResizeWidth();
  render(
    <OverviewWeekGrid plans={2} planCount={3} answered={1} firstPlanId="first" showProgress>
      <button id="first">Answer first plan</button>
      <input aria-label="Draft" defaultValue="Retained text" />
    </OverviewWeekGrid>,
  );
  width(1087);
  expect(screen.queryByRole("tablist")).toBeNull();
  width(1086);
  const current = screen.getByRole("tab", { name: "This (2)" });
  expect(current).toHaveAttribute("aria-selected", "true");
  current.focus();
  await userEvent.keyboard("{End}");
  expect(screen.getByRole("tab", { name: "Next" })).toHaveAttribute("aria-selected", "true");
  expect(screen.getByText("1 of 3 answered")).toBeVisible();
  await userEvent.click(screen.getByRole("link", { name: "2 plans to answer" }));
  await vi.waitFor(() =>
    expect(screen.getByRole("button", { name: "Answer first plan" })).toHaveFocus(),
  );
  expect(current).toHaveAttribute("aria-selected", "true");
  width(1728);
  width(375);
  expect(screen.getByRole("tabpanel")).toHaveAccessibleName("This (2)");
  expect(screen.getByRole("textbox")).toHaveValue("Retained text");
});

it("stacks editable weeks without tabs and keeps tabs for non-stacked week grids", () => {
  const width = stubResizeWidth();
  const { rerender } = render(
    <OverviewWeekGrid
      plans={2}
      planCount={3}
      answered={1}
      firstPlanId="first"
      showProgress
      stackWeeks
    >
      <button id="first">Answer first plan</button>
    </OverviewWeekGrid>,
  );
  width(320);
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("tabpanel")).toBeNull();
  expect(screen.getByRole("button", { name: "Answer first plan" })).toBeVisible();

  rerender(
    <OverviewWeekGrid
      plans={2}
      planCount={3}
      answered={1}
      firstPlanId="first"
      showProgress
      stackWeeks={false}
    >
      <button id="first">Answer first plan</button>
    </OverviewWeekGrid>,
  );
  expect(screen.getByRole("tablist")).toBeVisible();
  expect(screen.getByRole("tab", { name: "This (2)" })).toHaveAttribute("aria-selected", "true");
});

function DraftAndEditor() {
  const [text, setText] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  return (
    <div>
      <input aria-label="Draft" value={text} onChange={(event) => setText(event.target.value)} />
      <button type="button" onClick={() => setEditorOpen(true)}>
        Open editor
      </button>
      {editorOpen && <p>Editor open</p>}
    </div>
  );
}

it("keeps typed text and an open editor when the week grid switches between tabs and stack", async () => {
  const width = stubResizeWidth();
  render(
    <OverviewWeekGrid
      plans={2}
      planCount={3}
      answered={1}
      firstPlanId="first"
      showProgress
      stackWeeks
    >
      <DraftAndEditor />
    </OverviewWeekGrid>,
  );
  width(1728);
  await userEvent.type(screen.getByRole("textbox", { name: "Draft" }), "Typed before resize");
  await userEvent.click(screen.getByRole("button", { name: "Open editor" }));
  expect(screen.getByText("Editor open")).toBeVisible();

  width(320);
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("tabpanel")).toBeNull();
  expect(screen.getByRole("textbox", { name: "Draft" })).toHaveValue("Typed before resize");
  expect(screen.getByText("Editor open")).toBeVisible();

  width(1728);
  expect(screen.getByRole("textbox", { name: "Draft" })).toHaveValue("Typed before resize");
  expect(screen.getByText("Editor open")).toBeVisible();
});
