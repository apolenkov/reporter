import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useContext, useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { OverviewVisibleWeek } from "../overview-record-context/overview-record-context";
import { OverviewWeekGrid } from "./overview-week-grid";

const TABLET_WIDTH = 768;
const DESKTOP_WIDTH = 1280;

function measureAt(width: number): void {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly #notify: (entries: readonly { contentRect: { width: number } }[]) => void;
      constructor(notify: (entries: readonly { contentRect: { width: number } }[]) => void) {
        this.#notify = notify;
      }
      observe(): void {
        this.#notify([{ contentRect: { width } }]);
      }
      unobserve(): void {
        return undefined;
      }
      disconnect(): void {
        return undefined;
      }
    },
  );
}

function VisibleWeek() {
  return <output>{useContext(OverviewVisibleWeek) ?? "all weeks"}</output>;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function grid(children: React.ReactNode) {
  return (
    <OverviewWeekGrid plans={2} planCount={3} answered={1} firstPlanId="first" showProgress>
      {children}
    </OverviewWeekGrid>
  );
}

describe("OverviewWeekGrid", () => {
  it("keeps the week tabs and data-week in the markup and switches the active week", async () => {
    const user = userEvent.setup();
    measureAt(TABLET_WIDTH);
    const { container } = render(
      grid(
        <>
          <button id="first">Answer first plan</button>
          <input aria-label="Draft" defaultValue="Retained text" />
        </>,
      ),
    );
    const table = container.querySelector(".overview-table");
    expect(table).toHaveAttribute("data-week", "current");
    expect(table).toHaveClass("overview-table");
    const current = screen.getByRole("tab", { name: "This (2)" });
    expect(current).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveAccessibleName("This (2)");

    current.focus();
    await user.keyboard("{End}");
    expect(screen.getByRole("tab", { name: "Next" })).toHaveAttribute("aria-selected", "true");
    expect(table).toHaveAttribute("data-week", "next");
    expect(screen.getByText("1 of 3 answered")).toBeVisible();

    await user.click(screen.getByRole("link", { name: "2 plans to answer" }));
    await vi.waitFor(() => {
      expect(screen.getByRole("button", { name: "Answer first plan" })).toHaveFocus();
    });
    expect(table).toHaveAttribute("data-week", "current");
    expect(screen.getByRole("textbox")).toHaveValue("Retained text");
  });

  it("tells open records which week a narrow table shows", async () => {
    const user = userEvent.setup();
    measureAt(TABLET_WIDTH);
    render(grid(<VisibleWeek />));
    expect(screen.getByRole("status")).toHaveTextContent("current");
    await user.click(screen.getByRole("tab", { name: "Next" }));
    expect(screen.getByRole("status")).toHaveTextContent("next");
  });

  it("does not announce a tab panel when a wide table shows every week", () => {
    measureAt(DESKTOP_WIDTH);
    render(grid(<VisibleWeek />));
    expect(screen.queryByRole("tabpanel")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("all weeks");
  });

  it.each([
    { name: "a narrow grid with tabs", width: TABLET_WIDTH, stackWeeks: false, marker: "true" },
    { name: "a wide grid with tabs", width: DESKTOP_WIDTH, stackWeeks: false, marker: undefined },
    {
      name: "a narrow grid with stacked weeks",
      width: TABLET_WIDTH,
      stackWeeks: true,
      marker: undefined,
    },
  ])("marks $name for imperative focus", ({ width, stackWeeks, marker }) => {
    measureAt(width);
    const { container } = render(
      <OverviewWeekGrid
        plans={0}
        planCount={0}
        answered={0}
        firstPlanId={undefined}
        showProgress={false}
        stackWeeks={stackWeeks}
      >
        <p>Week content</p>
      </OverviewWeekGrid>,
    );
    expect(container.querySelector<HTMLElement>(".overview-table")?.dataset.narrow).toBe(marker);
  });

  it("server-renders the same tabs and data-week attribute", () => {
    const html = renderToStaticMarkup(grid(<p>Week content</p>));

    expect(html).toContain('data-week="current"');
    expect(html).toContain('data-overview-week-tab="current"');
    expect(html).toContain('data-overview-week-tab="next"');
    expect(html).toContain("overview-week-tabs");
  });
});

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
  return (value: number) => {
    act(() =>
      resize?.([{ contentRect: { width: value } }] as ResizeObserverEntry[], {} as ResizeObserver),
    );
  };
}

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
      <input
        aria-label="Draft"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
      />
      <button
        type="button"
        onClick={() => {
          setEditorOpen(true);
        }}
      >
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
