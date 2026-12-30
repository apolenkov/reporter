// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { JSX } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { showOnPhone } from "../../../../../shared/hooks/viewport/show-on-phone.test-support";
import { SessionContext, type SessionState } from "../../../../../shared/lib/auth/session-provider";
import type { StatusOverviewUnit } from "../../../model/status-overview-next-step/status-overview";
import { OverviewRecordContext } from "../../overview-record-context/overview-record-context";
import { StatusOverview } from "../../status-overview/status-overview";
import { model } from "../../status-overview-status-input/status-overview.fixtures";

// jsdom has no layout: the provider scrolls the link target into view.
Element.prototype.scrollIntoView = vi.fn();

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.location.hash = "";
  // A fresh path per test: the collapse store scopes its memory by user and report path.
  window.history.pushState({}, "", `/week/${String(window.history.length)}`);
});

const ANNA: SessionState = {
  user: { id: "anna-id", name: "Anna", email: "anna@example.com", role: "head" },
  organization: null,
  isLoading: false,
  isAuthenticated: true,
};
const BORIS: SessionState = {
  user: { id: "boris-id", name: "Boris", email: "boris@example.com", role: "head" },
  organization: null,
  isLoading: false,
  isAuthenticated: true,
};
const GUEST: SessionState = {
  user: null,
  organization: null,
  isLoading: false,
  isAuthenticated: false,
};

// The key the store is held to: the person's id and the report path, no more.
function collapseKey(session: SessionState): string {
  if (!session.user) throw new Error("Expected a signed-in user");
  const path = window.location.pathname;
  return `weeklyreport:week-collapsed:${encodeURIComponent(session.user.id)}:${path}`;
}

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

function asUser(session: SessionState, units: readonly StatusOverviewUnit[]): JSX.Element {
  return <SessionContext.Provider value={session}>{overview(units)}</SessionContext.Provider>;
}

const folds = () => screen.getAllByRole("button", { name: /^(Collapse|Expand) Duty/ });

describe("week-page card collapse", () => {
  it("rests the fold visible and quiet, not waiting for hover", () => {
    render(asUser(ANNA, [unit(1)]));
    const fold = screen.getByRole("button", { name: "Collapse Duty 1" });
    expect(fold.className).not.toContain("opacity-0");
    expect(fold.className).toContain("text-muted-foreground");
  });

  it("offers fold-all over several cards and switches its own label", async () => {
    const user = userEvent.setup();
    render(asUser(ANNA, [unit(1), unit(2)]));
    await user.click(screen.getByRole("button", { name: "Collapse all sections" }));
    expect(folds().every((fold) => fold.getAttribute("aria-expanded") === "false")).toBe(true);
    expect(screen.getByRole("button", { name: "Expand all sections" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Expand all sections" }));
    expect(screen.getByRole("button", { name: "Collapse all sections" })).toBeInTheDocument();
  });

  it("hides fold-all while there is one card", () => {
    render(asUser(ANNA, [unit(1)]));
    expect(screen.queryByRole("button", { name: /all sections/u })).toBeNull();
  });

  it("restores a phone choice only for the same person and report", async () => {
    showOnPhone();
    const user = userEvent.setup();
    const units = [unit(1), unit(2)];
    const week = window.location.pathname;
    const initial = render(asUser(ANNA, units));
    const second = () => screen.getByRole("button", { name: /^Activity ?Duty 2/u });
    const expanded = () =>
      Array.from(document.querySelectorAll("[data-unit-collapse]"), (button) =>
        button.getAttribute("aria-expanded"),
      );
    await user.click(second());
    expect(expanded()).toEqual(["false", "true"]);
    initial.unmount();
    const view = render(asUser(ANNA, units));
    expect(expanded()).toEqual(["false", "true"]);
    view.rerender(asUser(BORIS, units));
    expect(expanded()).toEqual(["true", "false"]);
    window.history.pushState({}, "", "/week/other");
    view.rerender(asUser(ANNA, units));
    expect(expanded()).toEqual(["true", "false"]);
    window.history.pushState({}, "", week);
    view.rerender(asUser(ANNA, units));
    expect(expanded()).toEqual(["false", "true"]);
    await user.click(second());
    view.unmount();
    render(asUser(ANNA, units));
    expect(expanded()).toEqual(["false", "false"]);
    expect(window.localStorage.getItem(collapseKey(ANNA))).toBeNull();
  });

  it("remembers which cards were folded across a reload", async () => {
    const user = userEvent.setup();
    const view = render(asUser(ANNA, [unit(1), unit(2)]));
    await user.click(screen.getByRole("button", { name: "Collapse Duty 2" }));
    expect(window.localStorage.getItem(collapseKey(ANNA))).toContain("activity:activity-2");
    view.unmount();
    render(asUser(ANNA, [unit(1), unit(2)]));
    expect(screen.getByRole("button", { name: "Expand Duty 2" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByRole("button", { name: "Collapse Duty 1" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("uses the first phone card if the chosen card is gone and works without storage", async () => {
    showOnPhone();
    const user = userEvent.setup();
    const units = [unit(1), unit(2)];
    window.sessionStorage.setItem(collapseKey(ANNA), "activity:removed");
    render(asUser(ANNA, units));
    const first = screen.getByRole("button", { name: /^Activity ?Duty 1/u });
    expect(first).toHaveAttribute("aria-expanded", "true");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Storage disabled");
    });
    await user.click(screen.getByRole("button", { name: /^Activity ?Duty 2/u }));
    expect(first).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps two users on one path apart and restores the first one", async () => {
    const user = userEvent.setup();
    const view = render(asUser(ANNA, [unit(1), unit(2)]));
    await user.click(screen.getByRole("button", { name: "Collapse Duty 2" }));
    // Another person at the same address starts from their own empty choice.
    view.rerender(asUser(BORIS, [unit(1), unit(2)]));
    expect(screen.getByRole("button", { name: "Collapse Duty 2" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "Collapse Duty 1" }));
    expect(window.localStorage.getItem(collapseKey(ANNA))).toContain("activity:activity-2");
    expect(window.localStorage.getItem(collapseKey(BORIS))).toContain("activity:activity-1");
    // The first person returns to their own folds, not to the second one's.
    view.rerender(asUser(ANNA, [unit(1), unit(2)]));
    expect(screen.getByRole("button", { name: "Expand Duty 2" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByRole("button", { name: "Collapse Duty 1" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("never reads the old key the whole browser shared", () => {
    window.localStorage.setItem(
      `weeklyreport:week-collapsed:${window.location.pathname}`,
      JSON.stringify(["activity:activity-1"]),
    );
    render(asUser(ANNA, [unit(1)]));
    expect(screen.getByRole("button", { name: "Collapse Duty 1" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("saves nothing while nobody is signed in", async () => {
    const user = userEvent.setup();
    render(asUser(GUEST, [unit(1), unit(2)]));
    await user.click(screen.getByRole("button", { name: "Collapse Duty 2" }));
    expect(screen.getByRole("button", { name: "Expand Duty 2" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(
      Object.keys(window.localStorage).some((key) =>
        key.startsWith("weeklyreport:week-collapsed:"),
      ),
    ).toBe(false);
  });

  it("keeps the page usable when storage is unavailable", async () => {
    const user = userEvent.setup();
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota exceeded");
    });
    const view = render(asUser(ANNA, [unit(1), unit(2)]));
    await user.click(screen.getByRole("button", { name: "Collapse Duty 2" }));
    expect(screen.getByRole("button", { name: "Expand Duty 2" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    const read = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    view.rerender(asUser(BORIS, [unit(1), unit(2)]));
    expect(read).toHaveBeenCalledWith(collapseKey(BORIS));
    expect(screen.getByRole("button", { name: "Collapse Duty 2" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("opens the collapsed card a link points into", async () => {
    const user = userEvent.setup();
    render(
      asUser(ANNA, [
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
    render(asUser(ANNA, [unit(1)]));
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
      asUser(ANNA, [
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
      asUser(ANNA, [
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
      {asUser(ANNA, [first, empty])}
    </OverviewRecordContext.Provider>,
  );
  await user.click(screen.getByRole("button", { name: "Collapse all sections" }));
  expect(screen.getByText(/A record is unfinished/)).toBeVisible();
  expect(screen.getAllByText("No risks").length).toBeGreaterThan(0);
});

it("folds by name or blank space but ignores selected text", async () => {
  const user = userEvent.setup();
  render(asUser(ANNA, [unit(1)]));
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
