import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ReportPeriod } from "../../report-sections";
import { FillFromButton } from "./fill-from-button";

// Typed builder: ReportPeriod requires a machine-readable periodStart; the
// sort-under-test reads periodStart, so the builder defaults the rest.
function makePeriod(
  overrides: Partial<ReportPeriod> & { readonly id: string },
): ReportPeriod {
  const { id, ...rest } = overrides;
  return {
    id,
    periodStart: new Date("2026-04-01T00:00:00.000Z"),
    weekLabel: "Week",
    dateRange: "—",
    isCurrent: false,
    ...rest,
  };
}

const pastPeriod: ReportPeriod = makePeriod({
  id: "2026-W16",
  dateRange: "Apr 14–20, 2026",
  sourceSectionId: "sec-W16",
  weekLabel: "Week 16",
  isSubmitted: true,
});

describe("FillFromButton — confirmation focus restoration", () => {
  type OpeningPath = "primary" | "picker";

  function openConfirmation(path: OpeningPath) {
    const primary = screen.getByRole("button", {
      name: "Fill from most recent submitted period",
    });
    const chevron = screen.getByRole("button", {
      name: "Choose past report to fill from",
    });

    if (path === "primary") {
      primary.focus();
      fireEvent.click(primary);
      return primary;
    }

    chevron.focus();
    fireEvent.click(chevron);
    const row = screen.getByRole("button", { name: /Week 16/ });
    row.focus();
    fireEvent.click(row);
    return chevron;
  }

  it.each([
    ["primary", "Escape"],
    ["primary", "Cancel"],
    ["picker", "Escape"],
    ["picker", "Cancel"],
  ] as const)(
    "returns focus to the %s segment after %s without filling",
    async (path, dismissal) => {
      const onFillFrom = vi.fn();
      render(<FillFromButton periods={[pastPeriod]} onFillFrom={onFillFrom} />);
      const returnTarget = openConfirmation(path);

      expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();

      if (dismissal === "Escape") {
        fireEvent.keyDown(document, { key: "Escape" });
      } else {
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
      }

      await waitFor(() =>
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
      );
      await waitFor(() => expect(returnTarget).toHaveFocus());
      expect(onFillFrom).not.toHaveBeenCalled();
    },
  );

  it("does not move focus to another segment when the return target becomes disabled", async () => {
    const onFillFrom = vi.fn();
    const { rerender } = render(
      <FillFromButton periods={[pastPeriod]} onFillFrom={onFillFrom} />,
    );
    const primary = openConfirmation("primary");

    rerender(
      <FillFromButton
        periods={[pastPeriod]}
        onFillFrom={onFillFrom}
        disabled={true}
      />,
    );
    fireEvent.keyDown(document, { key: "Escape" });

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );
    expect(primary).toBeDisabled();
    expect(primary).not.toHaveFocus();
    expect(
      screen.getByRole("button", { name: "Choose past report to fill from" }),
    ).not.toHaveFocus();
    expect(onFillFrom).not.toHaveBeenCalled();
  });

  it("does not leave focus on a detached target when the control unmounts", () => {
    const { unmount } = render(<FillFromButton periods={[pastPeriod]} />);
    const chevron = openConfirmation("picker");

    unmount();

    expect(chevron).not.toBeInTheDocument();
    expect(chevron).not.toHaveFocus();
    expect(document.body).toHaveFocus();
  });
});

describe("FillFromButton — 'Latest submitted' badge keyed by identity, not filtered index", () => {
  const week16: ReportPeriod = makePeriod({
    id: "2026-W16",
    dateRange: "Apr 14–20, 2026",
    sourceSectionId: "sec-W16",
    weekLabel: "Week 16",
    isSubmitted: true,
  });
  const week15: ReportPeriod = makePeriod({
    id: "2026-W15",
    dateRange: "Apr 7–13, 2026",
    sourceSectionId: "sec-W15",
    weekLabel: "Week 15",
    isSubmitted: true,
  });

  function openDropdown() {
    fireEvent.click(
      screen.getByRole("button", { name: "Choose past report to fill from" }),
    );
  }

  it("badges the real previous period (Week 16) when unfiltered", () => {
    render(<FillFromButton periods={[week16, week15]} />);
    openDropdown();

    const badge = screen.getByText("Latest submitted");
    expect(badge.closest("div")).toContainElement(screen.getByText(/Week 16/));
  });

  it("keeps the full date range visible: the title never truncates and badges wrap", () => {
    render(<FillFromButton periods={[week16, week15]} />);
    openDropdown();

    const title = screen.getByText(/Week 16/);
    expect(title).not.toHaveClass("truncate");
    expect(title).toHaveClass("min-w-fit");
    expect(screen.getByText("Latest submitted").closest("div")).toHaveClass(
      "flex-wrap",
    );
  });

  it("does not mislabel Week 15 as Latest submitted when a search excludes Week 16", () => {
    render(<FillFromButton periods={[week16, week15]} />);
    openDropdown();

    fireEvent.change(screen.getByPlaceholderText("Search reports…"), {
      target: { value: "Week 15" },
    });

    // The true previous period (Week 16) is filtered out entirely, so no
    // period in the remaining list — including filtered-index-0 Week 15 —
    // may carry the "Latest submitted" badge.
    expect(screen.getByText(/Week 15/)).toBeInTheDocument();
    expect(screen.queryByText("Latest submitted")).not.toBeInTheDocument();
  });

  it("keeps badging Week 16 as Latest submitted while a search still matches it", () => {
    render(<FillFromButton periods={[week16, week15]} />);
    openDropdown();

    // A query matching both rows must not disturb which row is badged.
    fireEvent.change(screen.getByPlaceholderText("Search reports…"), {
      target: { value: "Week 1" },
    });

    expect(screen.getByText(/Week 15/)).toBeInTheDocument();
    const badge = screen.getByText("Latest submitted");
    expect(badge.closest("div")).toContainElement(screen.getByText(/Week 16/));
  });
});

describe("FillFromButton — dropdown search resets on every close path", () => {
  const week16: ReportPeriod = makePeriod({
    id: "2026-W16",
    dateRange: "Apr 14–20, 2026",
    sourceSectionId: "sec-W16",
    weekLabel: "Week 16",
    isSubmitted: true,
  });
  const week15: ReportPeriod = makePeriod({
    id: "2026-W15",
    dateRange: "Apr 7–13, 2026",
    sourceSectionId: "sec-W15",
    weekLabel: "Week 15",
    isSubmitted: true,
  });

  function openDropdown() {
    fireEvent.click(
      screen.getByRole("button", { name: "Choose past report to fill from" }),
    );
  }

  function reopenAndReadSearch() {
    openDropdown();
    return screen.getByPlaceholderText<HTMLInputElement>("Search reports…")
      .value;
  }

  it("clears the search on Escape", () => {
    render(<FillFromButton periods={[week16, week15]} />);
    openDropdown();
    fireEvent.change(screen.getByPlaceholderText("Search reports…"), {
      target: { value: "Week 15" },
    });

    fireEvent.keyDown(document, { key: "Escape" });

    expect(reopenAndReadSearch()).toBe("");
  });

  it("clears the search on period selection", async () => {
    render(<FillFromButton periods={[week16, week15]} />);
    openDropdown();
    fireEvent.change(screen.getByPlaceholderText("Search reports…"), {
      target: { value: "Week 15" },
    });

    fireEvent.click(screen.getByText(/Week 15/));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument(),
    );

    expect(reopenAndReadSearch()).toBe("");
  });

  it("clears the search on an outside click", () => {
    render(<FillFromButton periods={[week16, week15]} />);
    openDropdown();
    fireEvent.change(screen.getByPlaceholderText("Search reports…"), {
      target: { value: "Week 15" },
    });

    fireEvent.mouseDown(document.body);

    expect(reopenAndReadSearch()).toBe("");
  });

  it("clears the search when the trigger toggles the dropdown closed", () => {
    render(<FillFromButton periods={[week16, week15]} />);
    const trigger = screen.getByRole("button", {
      name: "Choose past report to fill from",
    });
    fireEvent.click(trigger);
    fireEvent.change(screen.getByPlaceholderText("Search reports…"), {
      target: { value: "Week 15" },
    });

    fireEvent.click(trigger);

    expect(reopenAndReadSearch()).toBe("");
  });
});

describe("sortMostRecentFirst — newest-first from the machine-readable period start", () => {
  const period = (id: string, periodStart: Date): ReportPeriod =>
    makePeriod({ id, periodStart });

  it("sorts by periodStart descending regardless of display-dateRange formatting", async () => {
    const { sortMostRecentFirst } = await import("./fill-from-button-helpers");
    const older = period("older", new Date("2026-04-07T00:00:00.000Z"));
    const newer = period("newer", new Date("2026-04-14T00:00:00.000Z"));
    const noLabel = period("no-label", new Date("2026-04-21T00:00:00.000Z"));

    expect(
      sortMostRecentFirst([older, noLabel, newer]).map((p) => p.id),
    ).toEqual(["no-label", "newer", "older"]);
  });
});
