// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { showOnPhone } from "../../../../shared/hooks/viewport/show-on-phone.test-support";
import { revealAndFocus } from "../../../../shared/ui/feedback/reveal-and-focus";
import type { StatusOverviewUnit } from "../../model/status-overview-next-step/status-overview";
import { OverviewRecordContext } from "../overview-record-context/overview-record-context";
import { StatusOverview } from "../status-overview/status-overview";
import { model } from "../status-overview-status-input/status-overview.fixtures";
import { SavedRecords } from "./week-records-toggle";

function unit(overrides: Partial<StatusOverviewUnit> = {}): StatusOverviewUnit {
  return {
    key: "product:product-1",
    id: "product-1",
    kind: "product",
    name: "Billing",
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

type UnitRecord = NonNullable<StatusOverviewUnit["records"]>[number];

function record(key: string, kind: UnitRecord["kind"], complete = true): UnitRecord {
  return {
    key,
    kind,
    text: `Record ${key}`,
    stableId: key,
    details: complete
      ? [
          ["Impact", "Delay"],
          ["Mitigation", "Retry"],
        ]
      : [],
  };
}

const complete = [
  record("r1", "risk"),
  record("r2", "risk"),
  record("d1", "decision"),
  record("d2", "decision"),
];

function overview(records: readonly UnitRecord[], editable = false) {
  return (
    <StatusOverview
      variant="week-page"
      editable={editable}
      onAddRecord={editable ? vi.fn() : undefined}
      model={{
        periods: model.periods,
        previousPlanSource: null,
        sourceCounts: { previouslyPlanned: 0, currentWeek: 0, nextWeek: 0 },
        units: [unit({ records })],
      }}
    />
  );
}

const COUNTS = /^\d+ (?:risk|decision)/u;
const toggle = () => screen.getByRole("button", { name: COUNTS });
const panel = () => document.getElementById(toggle().getAttribute("aria-controls") ?? "");

describe("week-page records", () => {
  it("offers the lead the starts without records", () => {
    render(overview([], true));
    expect(document.querySelector('[id$="-records"]')).toBeNull();
    expect(screen.getByRole("button", { name: "+ Risk" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "+ Decision" })).toBeEnabled();
  });

  it("keeps the records of a lead in sight and only counts them in the header", () => {
    render(overview(complete, true));
    expect(screen.getByText("2 risks · 2 decisions")).toBeVisible();
    expect(screen.queryByRole("button", { name: COUNTS })).toBeNull();
    expect(screen.getByText("Record r1")).toBeVisible();
    expect(screen.getByText("Record d2")).toBeVisible();
  });

  it("starts open, stays printable and opens in place", async () => {
    const user = userEvent.setup();
    render(overview(complete));
    expect(toggle()).toHaveTextContent("2 risks · 2 decisions");
    expect(toggle()).not.toHaveClass("max-md:ml-auto");
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Record r1")).toBeVisible();
    await user.click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    expect(panel()).toHaveAttribute("inert");
    expect(panel()).toHaveClass("hidden", "print:block");
    expect(panel()).not.toHaveAttribute("hidden");
    await user.click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(panel()).not.toHaveAttribute("inert");
  });

  it("leaves out a kind the card has no records of", () => {
    const view = render(overview([record("d1", "decision")]));
    expect(toggle()).toHaveTextContent(/^1 decision$/u);
    view.rerender(overview([record("r1", "risk")]));
    expect(toggle()).toHaveTextContent(/^1 risk$/u);
  });

  it("opens for an incomplete record", () => {
    render(overview([record("r1", "risk", false)]));
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
  });

  it("opens when a record is added", async () => {
    const user = userEvent.setup();
    const view = render(overview([record("r1", "risk")]));
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Record r1")).toBeVisible();
    await user.click(toggle());
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
    view.rerender(overview([record("r1", "risk"), record("r2", "risk")]));
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
  });

  it("opens a closed panel of a collapsed card for a link to a record", async () => {
    const user = userEvent.setup();
    render(overview(complete));
    await user.click(screen.getByRole("button", { name: "Collapse Billing" }));
    expect(toggle()).toHaveTextContent("2 risks · 2 decisions");
    const target = document.getElementById("show-in-report:r1");
    await act(async () => {
      revealAndFocus(target, { scope: target?.closest("article") ?? null });
      await Promise.resolve();
    });
    expect(target).toHaveFocus();
    expect(target?.closest("[inert]")).toBeNull();
    expect(screen.getByRole("button", { name: "Collapse Billing" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
});

it("keeps the card expanded when adding a risk", async () => {
  const user = userEvent.setup();
  render(overview([], true));
  await user.click(screen.getByRole("button", { name: "+ Risk" }));
  expect(screen.getByRole("button", { name: "Collapse Billing" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
});

it("shows read-only records on a phone even after folding the list on desktop", async () => {
  const media = Object.assign(new EventTarget(), { matches: false });
  vi.stubGlobal("matchMedia", () => media);
  try {
    render(overview(complete));
    await userEvent.click(toggle());
    expect(panel()).toHaveAttribute("inert");
    media.matches = true;
    act(() => {
      media.dispatchEvent(new Event("change"));
    });
    for (const entry of complete) {
      const text = screen.getByText(entry.text);
      expect(text.closest("[inert], .hidden")).toBeNull();
      expect(text.closest("button")).toBeNull();
    }
    media.matches = false;
    act(() => {
      media.dispatchEvent(new Event("change"));
    });
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each([
  { editable: true, historical: true },
  { editable: false, historical: false },
])("keeps saved records read-only with active callbacks for %o", ({ editable, historical }) => {
  showOnPhone();
  try {
    const actions = { active: null, submitted: false, editRecord: vi.fn(), deleteRecord: vi.fn() };
    render(
      <OverviewRecordContext.Provider value={actions}>
        <SavedRecords
          unit={unit({ historical, records: complete })}
          editable={editable}
          panel={{ id: "records", open: true }}
        />
      </OverviewRecordContext.Provider>,
    );
    const list = screen.getByRole("list");
    expect(within(list).queryAllByRole("button")).toHaveLength(0);
    expect(within(list).getByText("Record d1")).toBeVisible();
    expect(within(list).getByText("Record r1")).toBeVisible();
  } finally {
    vi.unstubAllGlobals();
  }
});
