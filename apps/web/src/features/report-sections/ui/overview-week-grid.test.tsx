import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { OverviewWeekGrid } from "./overview-week-grid";

afterEach(() => vi.unstubAllGlobals());

it("switches at the table width and retains the selected week across resize", async () => {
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
  const width = (value: number) =>
    act(() =>
      resize?.(
        [{ contentRect: { width: value } }] as ResizeObserverEntry[],
        {} as ResizeObserver,
      ),
    );
  render(
    <OverviewWeekGrid
      plans={2}
      planCount={3}
      answered={1}
      firstPlanId="first"
      showProgress
    >
      <button id="first">Answer first plan</button>
      <input aria-label="Draft" defaultValue="Retained text" />
    </OverviewWeekGrid>,
  );
  width(1087);
  expect(screen.queryByRole("tablist")).toBeNull();
  width(1086);
  const current = screen.getByRole("tab", { name: "This week (2)" });
  expect(current).toHaveAttribute("aria-selected", "true");
  current.focus();
  await userEvent.keyboard("{End}");
  expect(screen.getByRole("tab", { name: "Next week" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  expect(screen.getByText("1 of 3 answered")).toBeVisible();
  await userEvent.click(
    screen.getByRole("link", { name: "2 plans to answer" }),
  );
  await vi.waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Answer first plan" }),
    ).toHaveFocus(),
  );
  expect(current).toHaveAttribute("aria-selected", "true");
  width(1728);
  width(375);
  expect(screen.getByRole("tabpanel")).toHaveAccessibleName("This week (2)");
  expect(screen.getByRole("textbox")).toHaveValue("Retained text");
});
