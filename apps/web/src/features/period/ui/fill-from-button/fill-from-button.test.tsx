import "@testing-library/jest-dom/vitest";

import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { ReportPeriod } from "../../../report-sections";
import { FillFromButton } from "./fill-from-button";

// Typed builder: ReportPeriod requires a machine-readable periodStart; the
// sort-under-test reads periodStart, so the builder defaults the rest.
function makePeriod(overrides: Partial<ReportPeriod> & { readonly id: string }): ReportPeriod {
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

describe("FillFromButton", () => {
  it("spaces menu actions and keeps the toolbar segments joined", () => {
    const { rerender } = render(<FillFromButton asMenuLines periods={[pastPeriod]} />);
    const group = () =>
      screen.getByRole("button", { name: "Choose past report to fill from" }).parentElement;
    expect(group()).toHaveClass("grid", "gap-2");
    rerender(<FillFromButton periods={[pastPeriod]} />);
    expect(group()).toHaveClass("inline-flex");
    expect(group()).not.toHaveClass("gap-2");
  });

  it("spells both actions out as menu lines that ask before they fill", () => {
    render(<FillFromButton asMenuLines periods={[pastPeriod]} onFillFrom={vi.fn()} />);
    expect(screen.getByText("Choose past report to fill from")).toBeVisible();
    fireEvent.click(screen.getByText("Fill from most recent submitted period"));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Week 16");
  });

  it("renders period list when past submitted periods exist", () => {
    const periods: ReportPeriod[] = [
      makePeriod({
        id: "2026-W17",
        dateRange: "Apr 21–27, 2026",
        sourceSectionId: "sec-W17",
        weekLabel: "Week 17",
        isCurrent: true,
        isSubmitted: false,
      }),
      makePeriod({
        id: "2026-W16",
        dateRange: "Apr 14–20, 2026",
        sourceSectionId: "sec-W16",
        weekLabel: "Week 16",
        isCurrent: false,
        isSubmitted: true,
      }),
    ];

    render(<FillFromButton periods={periods} />);
    const chevron = screen.getByRole("button", {
      name: "Choose past report to fill from",
    });
    fireEvent.click(chevron);

    expect(screen.getByText(/Week 16/)).toBeInTheDocument();
    expect(screen.queryByText(/Week 17/)).not.toBeInTheDocument();
  });

  const currentOnly = [
    makePeriod({
      id: "2026-W17",
      dateRange: "Apr 21–27, 2026",
      sourceSectionId: "sec-W17",
      weekLabel: "Week 17",
      isCurrent: true,
      isSubmitted: false,
    }),
  ];

  it("shows the archive hint when archived periods are hidden", () => {
    render(<FillFromButton periods={currentOnly} archivedHidden />);
    const chevron = screen.getByRole("button", {
      name: "Choose past report to fill from",
    });
    fireEvent.click(chevron);

    const panel = screen.getByRole("region", { name: "Past reports" });
    expect(chevron).toHaveAttribute("aria-expanded", "true");
    expect(chevron).toHaveAttribute("aria-controls", panel.id);
    expect(
      screen.getByText(
        "No submitted reports in open periods. Show closed (archived) report periods to see more.",
      ),
    ).toBeInTheDocument();
  });

  it("shows the plain empty state when no archive is hidden", () => {
    render(<FillFromButton periods={currentOnly} />);
    fireEvent.click(screen.getByRole("button", { name: "Choose past report to fill from" }));

    expect(screen.getByText("No submitted past reports found.")).toBeInTheDocument();
    expect(screen.queryByText(/closed \(archived\)/)).not.toBeInTheDocument();
  });

  it("explains the blocked main segment on focus and click, without confirming", async () => {
    render(<FillFromButton periods={currentOnly} />);
    const main = screen.getByRole("button", {
      name: "Fill from most recent submitted period",
    });
    const reason = "No submitted past report to fill from.";

    expect(main).toHaveAttribute("aria-disabled", "true");
    const describedBy = main.getAttribute("aria-describedby");
    expect(document.getElementById(describedBy ?? "")).toHaveTextContent(reason);
    act(() => {
      main.focus();
    });
    expect((await screen.findAllByText(reason)).length).toBeGreaterThan(0);
    fireEvent.click(main);
    expect(screen.getByRole("tooltip")).toHaveTextContent(reason);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("exposes the closed picker state without rendering an orphan region", () => {
    render(<FillFromButton periods={[pastPeriod]} />);

    const trigger = screen.getByRole("button", {
      name: "Choose past report to fill from",
    });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).not.toHaveAttribute("aria-controls");
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
  });

  it("closes the picker on Escape and marks the key as handled for the menu around it", () => {
    render(<FillFromButton periods={[pastPeriod]} />);
    const trigger = screen.getByRole("button", { name: "Choose past report to fill from" });
    fireEvent.click(trigger);
    expect(screen.getByRole("region", { name: "Past reports" })).toBeInTheDocument();

    const unhandled = fireEvent.keyDown(trigger, { key: "Escape" });

    expect(unhandled).toBe(false);
    expect(screen.queryByRole("region")).not.toBeInTheDocument();
    expect(fireEvent.keyDown(trigger, { key: "Escape" })).toBe(true);
  });

  it("uses the most recent submitted period when input order is unsorted", () => {
    const older = {
      ...pastPeriod,
      id: "older",
      sourceSectionId: "sec-older",
      weekLabel: "Week 15",
      dateRange: "Apr 7–13, 2026",
      periodStart: new Date("2026-04-07T00:00:00.000Z"),
    };
    const newer = {
      ...pastPeriod,
      id: "newer",
      sourceSectionId: "sec-newer",
      weekLabel: "Week 16",
      dateRange: "Apr 14–20, 2026",
      periodStart: new Date("2026-04-14T00:00:00.000Z"),
    };

    render(<FillFromButton periods={[older, newer]} />);
    fireEvent.click(
      screen.getByRole("button", {
        name: "Fill from most recent submitted period",
      }),
    );

    expect(screen.getByRole("alertdialog", { name: "Fill from Week 16?" })).toBeInTheDocument();
  });

  it("renders an Archived badge on archived rows and not on non-archived rows", () => {
    const periods: ReportPeriod[] = [
      makePeriod({
        id: "2026-W16",
        dateRange: "Apr 14–20, 2026",
        sourceSectionId: "sec-W16",
        weekLabel: "Week 16",
        isCurrent: false,
        isSubmitted: true,
        archived: true,
      }),
      makePeriod({
        id: "2026-W15",
        dateRange: "Apr 7–13, 2026",
        sourceSectionId: "sec-W15",
        weekLabel: "Week 15",
        isCurrent: false,
        isSubmitted: true,
      }),
    ];

    render(<FillFromButton periods={periods} />);
    fireEvent.click(screen.getByRole("button", { name: "Choose past report to fill from" }));

    // Archived row: badge present and colocated with the week label
    const archivedBadge = screen.getByText("Archived");
    expect(archivedBadge).toBeInTheDocument();
    const week16Label = screen.getByText(/Week 16/);
    expect(archivedBadge.closest("div")).toContainElement(week16Label);

    // Non-archived row: no Archived badge rendered at all
    expect(screen.getByText(/Week 15/).closest("div")).not.toContainElement(archivedBadge);
  });

  it("shows no-match message when search yields no results", () => {
    const periods: ReportPeriod[] = [
      makePeriod({
        id: "2026-W05",
        dateRange: "May 4–10",
        sourceSectionId: "sec-W05",
        weekLabel: "Week 5",
        isCurrent: false,
        isSubmitted: true,
      }),
    ];

    render(<FillFromButton periods={periods} />);
    const chevron = screen.getByRole("button", {
      name: "Choose past report to fill from",
    });
    fireEvent.click(chevron);

    const searchInput = screen.getByPlaceholderText("Search reports…");
    fireEvent.change(searchInput, { target: { value: "zzz" } });

    expect(screen.getByText("No reports match your search.")).toBeInTheDocument();
  });
});

describe("FillFromButton — a11y regression: aria-hidden decorative SVGs", () => {
  // Both triggers are icon-only ToolbarIconButtons; their accessible names
  // come from aria-labels, not visible text.
  it("CopyIcon svg has aria-hidden='true'", () => {
    render(<FillFromButton periods={[pastPeriod]} />);

    const fillButton = screen.getByRole("button", {
      name: "Fill from most recent submitted period",
    });
    const svg = fillButton.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("main fill segment of the split-button has aria-label and matching tooltip", () => {
    render(<FillFromButton periods={[pastPeriod]} />);

    const fillButton = screen.getByRole("button", {
      name: "Fill from most recent submitted period",
    });
    expect(fillButton).toBeInTheDocument();
    expect(fillButton).toHaveAttribute("title", "Fill from most recent submitted period");
    const svg = fillButton.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("ChevronDown svg has aria-hidden='true'", () => {
    render(<FillFromButton periods={[pastPeriod]} />);

    const triggerButton = screen.getByRole("button", {
      name: "Choose past report to fill from",
    });
    const svg = triggerButton.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("chevron segment contains svg with aria-hidden='true' and accessible name is 'Choose past report to fill from'", () => {
    render(<FillFromButton periods={[pastPeriod]} />);

    const triggerButton = screen.getByRole("button", {
      name: "Choose past report to fill from",
    });
    expect(triggerButton).toBeInTheDocument();
    expect(triggerButton).toHaveAttribute("title", "Choose past report to fill from");
    const svg = triggerButton.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("renders the two segments as ONE joined split-button (shared container)", () => {
    render(<FillFromButton periods={[pastPeriod]} />);

    const main = screen.getByRole("button", {
      name: "Fill from most recent submitted period",
    });
    const chevron = screen.getByRole("button", {
      name: "Choose past report to fill from",
    });
    expect(main.parentElement).toBe(chevron.parentElement);
  });
});

describe("FillFromButton — responsive touch-target geometry", () => {
  it("floors both mobile segments without changing the compact desktop contract", () => {
    render(<FillFromButton periods={[pastPeriod]} />);

    const main = screen.getByRole("button", {
      name: "Fill from most recent submitted period",
    });
    const chevron = screen.getByRole("button", {
      name: "Choose past report to fill from",
    });

    // jsdom does not evaluate media queries; the responsive utility classes
    // are the regression teeth for the mobile 44px floor.
    for (const button of [main, chevron]) {
      expect(button.className.split(/\s+/)).toContain("max-md:min-h-[var(--touch-target-min)]");
      expect(button.className.split(/\s+/)).toContain("max-md:min-w-[var(--touch-target-min)]");
      expect(button.className.split(/\s+/)).toContain("h-full");
    }

    // The shared toolbar token remains the desktop sizing contract; the
    // mobile-only floor must not become an unconditional desktop min-height.
    const container = main.parentElement;
    expect(container?.className.split(/\s+/)).toContain("h-[var(--toolbar-control-h)]");
    expect(main.className.split(/\s+/)).not.toContain("min-h-[var(--touch-target-min)]");
  });
});

describe("FillFromButton — locked on a reopened period", () => {
  // On a reopened period the section carries published-lineage records, so the
  // server's fillFrom guard rejects every source. Block both segments and
  // surface the reason instead of offering a doomed action.
  const lockedReason =
    "Fill from previous cannot replace records that are part of the published report.";

  it("keeps both segments focusable and shows the reason on focus", async () => {
    render(<FillFromButton periods={[pastPeriod]} lockedReason={lockedReason} />);

    const main = screen.getByRole("button", {
      name: "Fill from most recent submitted period",
    });
    const chevron = screen.getByRole("button", {
      name: "Choose past report to fill from",
    });

    expect(main).toHaveAttribute("aria-disabled", "true");
    expect(chevron).toHaveAttribute("aria-disabled", "true");
    expect(main).toBeEnabled();
    expect(chevron).toBeEnabled();
    expect(main).toHaveAccessibleDescription(lockedReason);
    expect(chevron).toHaveAccessibleDescription(lockedReason);
    act(() => {
      chevron.focus();
    });
    expect((await screen.findAllByText(lockedReason)).length).toBeGreaterThan(0);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(lockedReason);
    expect(chevron).toHaveFocus();
    expect(chevron).toHaveAccessibleDescription(lockedReason);
    fireEvent.click(chevron);
    expect(chevron).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByRole("tooltip")).toHaveTextContent(lockedReason);
    expect(chevron).toHaveFocus();
    expect(chevron).toHaveAccessibleDescription(lockedReason);

    act(() => {
      chevron.blur();
    });
    await waitFor(() => {
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });
    expect(chevron).toHaveAccessibleDescription(lockedReason);
  });

  it("does not open the confirm dialog when the locked main segment is clicked", () => {
    const onFillFrom = vi.fn();
    render(
      <FillFromButton periods={[pastPeriod]} lockedReason={lockedReason} onFillFrom={onFillFrom} />,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Fill from most recent submitted period",
      }),
    );

    expect(
      screen.queryByRole("alertdialog", { name: "Fill from Week 16?" }),
    ).not.toBeInTheDocument();
    expect(onFillFrom).not.toHaveBeenCalled();
  });
});

describe("FillFromButton — icon triggers keep the fill flow", () => {
  it("copy trigger opens the confirm dialog and confirming fires onFillFrom with the section id", () => {
    const onFillFrom = vi.fn();
    render(<FillFromButton periods={[pastPeriod]} onFillFrom={onFillFrom} />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Fill from most recent submitted period",
      }),
    );

    expect(screen.getByRole("alertdialog", { name: "Fill from Week 16?" })).toBeInTheDocument();

    expect(screen.getByRole("alertdialog")).toHaveTextContent(
      "This will overwrite your current draft with data from Week 16 (Apr 14–20, 2026). Items for this week, risks and decisions will be replaced. Priorities are not carried over.",
    );

    fireEvent.click(screen.getByRole("button", { name: /Replace & fill/ }));
    expect(onFillFrom).toHaveBeenCalledOnce();
    expect(onFillFrom).toHaveBeenCalledWith("sec-W16");
  });

  it("keeps the selected period open with an inline error and retries it", async () => {
    const onFillFrom = vi
      .fn<(sourceSectionId: string) => Promise<void>>()
      .mockRejectedValueOnce(new Error("Fill from failed. Try again."))
      .mockResolvedValueOnce();
    render(<FillFromButton periods={[pastPeriod]} onFillFrom={onFillFrom} />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Fill from most recent submitted period",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Replace & fill" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Fill from failed. Try again.");
    expect(screen.getByRole("alertdialog", { name: "Fill from Week 16?" })).toBeInTheDocument();
    expect(onFillFrom).toHaveBeenNthCalledWith(1, "sec-W16");

    fireEvent.click(screen.getByRole("button", { name: "Replace & fill" }));

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(onFillFrom).toHaveBeenNthCalledWith(2, "sec-W16");
  });
});
