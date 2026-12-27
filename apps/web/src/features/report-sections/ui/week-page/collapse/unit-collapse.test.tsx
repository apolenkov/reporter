// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { StatusOverviewUnit } from "../../../model/status-overview-next-step/status-overview";
import { OverviewRecordContext } from "../../overview-record-context/overview-record-context";
import { StatusOverview } from "../../status-overview/status-overview";
import { model } from "../../status-overview-status-input/status-overview.fixtures";

// jsdom has no layout: the provider scrolls the link target into view.
Element.prototype.scrollIntoView = vi.fn();

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.location.hash = "";
  // A fresh path per test: the collapse store scopes its memory by report path.
  window.history.pushState({}, "", `/${Math.random().toString(36).slice(2)}`);
});

function unit(index: number, overrides: Partial<StatusOverviewUnit> = {}): StatusOverviewUnit {
  const [base] = model.units;
  if (!base) throw new Error("Expected one unit");
  return {
    ...base,
    key: `activity:activity-${String(index)}`,
    id: `activity-${String(index)}`,
    name: `Duty ${String(index)}`,
    ...overrides,
  };
}

function overview(units: readonly StatusOverviewUnit[]) {
  return (
    <StatusOverview variant="week-page" editable model={{ ...model, units }} onAddItem={vi.fn()} />
  );
}

const folds = () => screen.getAllByRole("button", { name: /^(Collapse|Expand) Duty/ });

describe("week-page card collapse", () => {
  it("rests the fold visible and quiet, not waiting for hover", () => {
    render(overview([unit(1)]));
    const fold = screen.getByRole("button", { name: "Collapse Duty 1" });
    expect(fold.className).not.toContain("opacity-0");
    expect(fold.className).toContain("text-muted-foreground");
  });

  it("offers fold-all over several cards and switches its own label", async () => {
    const user = userEvent.setup();
    render(overview([unit(1), unit(2)]));
    await user.click(screen.getByRole("button", { name: "Collapse all sections" }));
    expect(folds().every((fold) => fold.getAttribute("aria-expanded") === "false")).toBe(true);
    expect(screen.getByRole("button", { name: "Expand all sections" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Expand all sections" }));
    expect(screen.getByRole("button", { name: "Collapse all sections" })).toBeInTheDocument();
  });

  it("hides fold-all while there is one card", () => {
    render(overview([unit(1)]));
    expect(screen.queryByRole("button", { name: /all sections/u })).toBeNull();
  });

  it("remembers which cards were folded across a reload", async () => {
    const user = userEvent.setup();
    const view = render(overview([unit(1), unit(2)]));
    await user.click(screen.getByRole("button", { name: "Collapse Duty 2" }));
    expect(
      window.localStorage.getItem(`weeklyreport:week-collapsed:${window.location.pathname}`),
    ).toContain("activity:activity-2");
    view.unmount();
    render(overview([unit(1), unit(2)]));
    expect(screen.getByRole("button", { name: "Expand Duty 2" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByRole("button", { name: "Collapse Duty 1" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("opens the collapsed card a link points into", async () => {
    const user = userEvent.setup();
    render(
      overview([
        unit(1, {
          records: [{ key: "r1", kind: "risk", text: "Late", details: [["Impact", "Delay"]] }],
        }),
      ]),
    );
    await user.click(screen.getByRole("button", { name: "Collapse Duty 1" }));
    act(() => {
      window.location.hash = "#show-in-report:r1";
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    });
    // The link opens the folded card, so the fold button now offers to
    // collapse it again and reports the card as expanded.
    expect(screen.getByRole("button", { name: "Collapse Duty 1" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
});

describe("week-page entry field and new records", () => {
  it("stands the field under the column title, above the records", () => {
    render(overview([unit(1)]));
    const field = document.querySelector('[data-overview-create-lane="current"]');
    const first = document.querySelector('[data-testid="overview-lineage-row"]');
    expect(field).not.toBeNull();
    if (!field || !first) throw new Error("Expected the field and rows");
    expect(field.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const next = document.querySelector('[data-overview-create-lane="next"]');
    expect(next).not.toBeNull();
  });

  it("flashes a fresh record once and announces it", () => {
    const base = unit(1);
    const columns = base.columns;
    const view = render(
      overview([
        { ...base, columns: { ...columns, currentWeek: { availability: "available", items: [] } } },
      ]),
    );
    const items = [
      {
        key: "current:item-9",
        recordId: "item-9",
        source: "current" as const,
        editTarget: { recordId: "item-9", source: "current" as const },
        stableId: "item-9",
        text: "Paged twice",
        tag: "delivery",
        stageNames: [],
        pausedReason: null,
        resolution: null,
        outcomeHistory: [],
        comments: [],
        canResolve: false,
        canRestore: false,
        workflowStatus: "in_progress" as const,
        continuity: "unplanned" as const,
      },
    ];
    // The flash timer must land on the fake clock, so it starts while it runs.
    vi.useFakeTimers();
    view.rerender(
      overview([
        {
          ...base,
          columns: { ...columns, currentWeek: { availability: "available", items } },
        },
      ]),
    );
    expect(document.querySelector("[data-new-record]")).toHaveClass("overview-new-entry");
    expect(
      screen
        .getAllByRole("status", { hidden: true })
        .some((node) => node.textContent.includes("Added: Paged twice")),
    ).toBe(true);
    act(() => {
      vi.advanceTimersByTime(1300);
    });
    expect(document.querySelector("[data-new-record]")).toBeNull();
    vi.useRealTimers();
  });
});

it("distinguishes an empty folded card from one with submission errors", async () => {
  const user = userEvent.setup();
  const first = unit(1);
  const empty = unit(2, {
    status: "on-track",
    columns: { ...first.columns, currentWeek: { availability: "available", items: [] } },
  });
  render(
    <OverviewRecordContext.Provider
      value={{
        active: null,
        submitted: false,
        blockingIssues: [
          { overviewFocus: first.key },
          { overviewFocus: "edit:current:item-1" },
          { overviewFocus: "product:other" },
        ],
      }}
    >
      {overview([first, empty])}
    </OverviewRecordContext.Provider>,
  );
  await user.click(screen.getByRole("button", { name: "Collapse all sections" }));
  expect(screen.getByText(/A record is unfinished/)).toBeVisible();
  expect(screen.getAllByText("No risks").length).toBeGreaterThan(0);
});

it("folds by name or blank space but ignores selected text", async () => {
  const user = userEvent.setup();
  render(overview([unit(1)]));
  const name = screen.getByText("Duty 1");
  await user.click(name);
  expect(folds()[0]).toHaveAttribute("aria-expanded", "false");
  const header = screen.getByTestId("week-header");
  await user.click(header);
  expect(folds()[0]).toHaveAttribute("aria-expanded", "true");
  window.getSelection()?.selectAllChildren(name);
  header.click();
  expect(folds()[0]).toHaveAttribute("aria-expanded", "true");
});
