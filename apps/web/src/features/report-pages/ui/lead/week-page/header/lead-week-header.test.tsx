// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { PeriodNavigator } from "../../../../../period";
import type { LeadFormLoadedViewModel } from "../../../../../report-sections";
import { LeadWeekStateLine, type LeadWeekStateLineProps } from "../lead-week-state-line";
import { LeadWeekActions, WeekViewMode } from "./lead-week-actions";
import { LeadWeekHeader } from "./lead-week-header";

const push = vi.fn();
const params = vi.fn(() => new URLSearchParams());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  usePathname: () => "/reporter/report",
  useSearchParams: () => params(),
}));

const DEADLINE = new Date("2026-12-25T18:00:00.000Z");
const PERIODS = [21, 14].map((day) => ({
  id: `week-${day}`,
  periodStart: new Date(`2026-12-${day}T00:00:00.000Z`),
  weekLabel: `Week of ${day}`,
  dateRange: `Dec ${day}`,
  isCurrent: day === 21,
}));

function viewModel(overrides: Partial<LeadFormLoadedViewModel> = {}): LeadFormLoadedViewModel {
  return {
    isReadOnly: false,
    hasPendingReopen: false,
    reportStatus: "draft",
    reopened: false,
    publishedAt: null,
    submittedAt: null,
    reportDeadline: DEADLINE,
    organizationTimeZone: "UTC",
    ...overrides,
  } as LeadFormLoadedViewModel;
}

function renderLine(props: Partial<LeadWeekStateLineProps> = {}) {
  return render(
    <LeadWeekStateLine
      viewModel={viewModel()}
      isSubmitted={false}
      saveStatus="All changes saved"
      pendingInput={false}
      undo={null}
      retry={null}
      {...props}
    />,
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-22T09:00:00.000Z"));
});
afterEach(() => {
  vi.useRealTimers();
  push.mockClear();
});

describe("lead week state line", () => {
  it("wraps status and deadline together beside Undo on narrow screens", () => {
    renderLine({ undo: <button type="button">Undo</button> });
    const text = screen.getByTestId("lead-report-deadline").parentElement;
    expect(text).toContainElement(screen.getByTestId("overview-save-state"));
    expect(text).not.toContainElement(screen.getByRole("button", { name: "Undo" }));
    expect(text).toHaveClass("min-w-0", "flex-1", "flex-wrap", "basis-40");
  });

  it("lets the phone state line grow for the only undo action", () => {
    renderLine({ undo: <button type="button">Undo</button> });
    expect(screen.getByRole("button", { name: "Undo" }).parentElement).toHaveClass(
      "min-h-12",
      "flex-wrap",
    );
  });
  it("shows the save status and a short due day in a draft", () => {
    renderLine();

    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByTestId("overview-save-state")).toHaveTextContent("All changes saved");
    expect(screen.getByText("Due Friday, 6:00 PM UTC")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByTestId("lead-report-deadline")).toHaveTextContent("3 days left");
    expect(screen.getByTestId("lead-report-status-line").parentElement).toHaveClass("sr-only");
  });

  it("names the organization zone next to the short due time", () => {
    renderLine({ viewModel: viewModel({ organizationTimeZone: "Europe/Moscow" }) });

    expect(screen.getByText("Due Friday, 9:00 PM MSK")).toBeVisible();
  });

  it("says how to release Submit while an entry is open", () => {
    renderLine({ saveStatus: "1 unsaved change", pendingInput: true });

    expect(
      screen.getByText("Save or discard the open change before using report actions."),
    ).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent("1 unsaved change");
    expect(screen.queryByTestId("lead-report-deadline")).not.toBeInTheDocument();
  });

  it("reserves room for Undo at enlarged phone sizes and shortens the pending hint", () => {
    renderLine({
      saveStatus: "1 unsaved change",
      pendingInput: true,
      undo: <button type="button">Undo</button>,
    });
    const short = screen.getByText("Save your edit");
    expect(short).toHaveClass("md:hidden");
    expect(short).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("status")).toHaveTextContent("1 unsaved change");
    expect(screen.getByRole("button", { name: "Undo" })).toBeVisible();
  });

  it("keeps the open entry hint in the text area without scrolling Undo away", () => {
    renderLine({ pendingInput: true, undo: <button type="button">Undo</button> });
    const hint = screen.getByText("Save or discard the open change before using report actions.");
    expect(hint.parentElement).not.toHaveClass("max-md:max-h-12");
    expect(hint.parentElement).not.toHaveClass("max-md:overflow-y-auto");
    expect(hint.parentElement).not.toContainElement(screen.getByRole("button", { name: "Undo" }));
  });

  it.each(["Saving…", "Offline. Your text stays on this page"])("keeps %s whole", (status) => {
    renderLine({ saveStatus: status, retry: <button type="button">Retry saving</button> });

    const message = screen.getByRole("status");
    expect(message).toHaveTextContent(status);
    expect(message.closest(".overflow-y-auto")).toBeNull();
    expect(screen.getByRole("button", { name: "Retry saving" })).toBeInTheDocument();
  });

  it.each([
    ["2026-12-25T09:00:00.000Z", "less than a day left"],
    ["2026-12-26T09:00:00.000Z", "Deadline passed"],
  ])("shows the full copy at %s", (now, copy) => {
    vi.setSystemTime(new Date(now));
    renderLine();

    expect(screen.getByTestId("lead-report-deadline")).toHaveTextContent(copy);
    expect(screen.queryByText("Due Friday, 6:00 PM UTC")).not.toBeInTheDocument();
  });

  it.each([
    ["returned", { reopened: true }, "Draft"],
    ["archived", { isReadOnly: true }, "read-only"],
    ["published", { reportStatus: "published", isReadOnly: true } as const, "Published"],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("keeps the status line visible when %s", (_state, overrides, copy) => {
    renderLine({ viewModel: viewModel(overrides) });

    const line = screen.getByTestId("lead-report-status-line");
    expect(line).toHaveTextContent(copy);
    expect(line.parentElement).not.toHaveClass("sr-only");
  });

  it("states a submitted report without a save status or deadline", () => {
    renderLine({ isSubmitted: true });

    expect(screen.getByTestId("lead-report-status-line")).toHaveTextContent("Submitted");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByTestId("lead-report-deadline")).not.toBeInTheDocument();
  });
});

describe("lead week header", () => {
  it("keeps the step and slide on the addressed week without opening another author's report", () => {
    params.mockReturnValueOnce(
      new URLSearchParams("mode=slides&authorId=other&step=preview&slide=3"),
    );
    render(<WeekViewMode reportId="week-21" slidesMode />);
    const report = screen.getByRole("link", { name: "Report" });
    const slides = screen.getByRole("link", { name: "Slides" });
    expect(report).toHaveAttribute("href", "/reporter/report/week-21?step=preview&slide=3");
    expect(report).not.toHaveAttribute("aria-current");
    expect(slides).toHaveAttribute("aria-current", "page");
    expect(slides).toHaveAttribute(
      "href",
      "/reporter/report/week-21?step=preview&slide=3&mode=slides&authorId=other",
    );
  });

  it("keeps the focusable heading and one action group", () => {
    render(
      <LeadWeekHeader
        title="Week of December 21–27"
        range="December 21–27"
        titleHint="Week 52"
        arrows={null}
        stateLine={null}
        actions={
          <LeadWeekActions
            saveStatusShort="Saved"
            reportId={null}
            slidesMode={false}
            more={null}
            primary={<button type="button">Submit</button>}
          />
        }
      />,
    );

    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveAccessibleName("Week of December 21–27");
    expect(screen.getByText("Week of")).toHaveClass("max-md:sr-only");
    expect(heading).toHaveAttribute("tabindex", "-1");
    expect(heading).toHaveAttribute("data-report-heading");
    expect(heading).toHaveAttribute("title", "Week 52");
    expect(screen.getByText("Saved")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("link", { name: "Slides" })).toHaveAttribute(
      "href",
      "/reporter/report?mode=slides",
    );
    expect(screen.getByTestId("lead-week-actions")).toHaveAttribute("data-print-hide", "true");
  });
});

describe("lead week actions bar", () => {
  it("marks the bar as menu-only when no action or save status is left", () => {
    render(
      <LeadWeekActions
        saveStatusShort={undefined}
        reportId="week-21"
        slidesMode={false}
        more={null}
        primary={null}
      />,
    );

    const bar = screen.getByTestId("lead-week-actions");
    expect(bar).toHaveAttribute("data-menu-only", "true");
    // Returned to the header line on a phone, the menu hugs the right edge
    // instead of claiming the whole row and pushing itself below the title.
    expect(bar).not.toHaveClass("max-md:w-full");
    expect(bar).toHaveClass("max-md:ml-auto", "max-md:shrink-0");
  });

  it.each([
    [
      "a primary action",
      { saveStatusShort: undefined, primary: <button type="button">Submit</button> },
    ],
    ["the phone save status", { saveStatusShort: "Saved", primary: null }],
  ])("keeps the pinned bar when the group still carries %s", (_name, caseProps) => {
    render(
      <LeadWeekActions
        saveStatusShort={caseProps.saveStatusShort}
        reportId="week-21"
        slidesMode={false}
        more={null}
        primary={caseProps.primary}
      />,
    );

    expect(screen.getByTestId("lead-week-actions")).not.toHaveAttribute("data-menu-only");
    // The pinned bar still spans the phone width: it is the bar, not the row.
    expect(screen.getByTestId("lead-week-actions")).toHaveClass("max-md:w-full");
  });
});

describe("period navigator parts", () => {
  it("renders the arrows without the week list and explains the latest week", () => {
    render(<PeriodNavigator parts="arrows" explainLatest periods={PERIODS} />);

    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next period" })).toHaveAccessibleDescription(
      /latest week/u,
    );
    expect(screen.getByRole("button", { name: "Previous period" })).toHaveAttribute(
      "data-size",
      "icon-touch",
    );
  });

  it("renders the week list without arrows", () => {
    render(<PeriodNavigator parts="picker" periods={PERIODS} />);

    expect(screen.getByRole("combobox")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Next period" })).not.toBeInTheDocument();
  });

  it("moves one week for one swipe when both parts are mounted", () => {
    render(
      <>
        <PeriodNavigator parts="arrows" periods={PERIODS} />
        <PeriodNavigator parts="picker" periods={PERIODS} />
      </>,
    );

    for (const group of screen.getAllByRole("group")) {
      fireEvent.touchStart(group, { touches: [{ clientX: 0, clientY: 0 }] });
      fireEvent.touchEnd(group, { changedTouches: [{ clientX: 200, clientY: 0 }] });
    }

    expect(push).toHaveBeenCalledTimes(1);
  });
});
