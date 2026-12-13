// PeriodNavigator tests pin shareable path-segment URLs and custom addressed
// paths; the listbox keeps archived options compatible with neutral badges.
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const replace = vi.fn();
const push = vi.fn();
const navigationState: { searchParams: URLSearchParams; pathname: string } = {
  searchParams: new URLSearchParams(),
  pathname: "/reporter/report",
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push }),
  useSearchParams: () => navigationState.searchParams,
  usePathname: () => navigationState.pathname,
}));
import { PeriodNavigator } from "./period-navigator";
import { getTrigger, PERIODS } from "./period-navigator.fixtures";

describe("PeriodNavigator (lead)", () => {
  beforeEach(() => {
    replace.mockReset();
    push.mockReset();
    navigationState.searchParams = new URLSearchParams();
    navigationState.pathname = "/reporter/report";
  });

  it("uses currentPeriodId on a viewer pathname for selection and adjacent navigation", () => {
    navigationState.pathname = "/reports/2026-W16";
    render(
      <PeriodNavigator
        periods={PERIODS}
        currentPeriodId="2026-W16"
        urlBuilder={(periodId) => `/reports/${periodId}`}
      />,
    );

    const trigger = getTrigger();
    expect(trigger).toHaveTextContent("Apr 14–20, 2026");
    expect(trigger).not.toHaveTextContent("Apr 21–27, 2026 (Current)");

    fireEvent.click(trigger);
    const addressedOption = screen.getByRole("option", {
      name: /Apr 14–20, 2026/,
    });
    const newestOption = screen.getByRole("option", {
      name: /Apr 21–27, 2026 \(Current\)/,
    });
    expect(addressedOption).toHaveAttribute("aria-selected", "true");
    expect(newestOption).toHaveAttribute("aria-selected", "false");

    fireEvent.click(newestOption);
    expect(push).toHaveBeenCalledWith("/reports/2026-W17");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    // Keep the adjacent-navigation assertions independent from the direct pick.
    push.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "Previous period" }));
    fireEvent.click(screen.getByRole("button", { name: "Next period" }));
    expect(push).toHaveBeenNthCalledWith(1, "/reports/2026-W15");
    expect(push).toHaveBeenNthCalledWith(2, "/reports/2026-W17");
  });

  it("resolves the same period when currentPeriodId agrees with the pathname", () => {
    navigationState.pathname = "/reporter/report/2026-W16";
    render(<PeriodNavigator periods={PERIODS} currentPeriodId="2026-W16" />);

    expect(getTrigger()).toHaveTextContent("Apr 14–20, 2026");
    expect(getTrigger()).not.toHaveTextContent("Apr 21–27, 2026 (Current)");
    fireEvent.click(getTrigger());
    expect(
      screen.getByRole("option", { name: /Apr 14–20, 2026/ }),
    ).toHaveAttribute("aria-selected", "true");
  });

  it("ignores a stale ?period= query (retired) and defaults to the current period", () => {
    navigationState.pathname = "/reporter/report";
    navigationState.searchParams = new URLSearchParams("period=2026-W15");
    render(<PeriodNavigator periods={PERIODS} />);
    // No path-segment id → defaults to PERIODS[0] (2026-W17, the current week).
    expect(getTrigger()).toHaveTextContent("Apr 21–27, 2026 (Current)");
  });

  it("does not carry repeated report scalars into another period", () => {
    navigationState.searchParams = new URLSearchParams(
      "mode=slides&mode=edit&feedback=a&feedback=b&archive=1&tag=a&tag=b",
    );
    render(<PeriodNavigator periods={PERIODS} />);
    fireEvent.click(screen.getByRole("button", { name: /previous period/i }));
    expect(push).toHaveBeenCalledWith(
      "/reporter/report/2026-W16?archive=1&tag=a&tag=b",
    );
  });

  // Two navigators can coexist on one page. Module-level constant ids would
  // collide, breaking aria-controls / aria-activedescendant. useId scopes per instance.
  describe("scoped instance ids (no duplicate ids across two navigators)", () => {
    it("two navigators on one page expose distinct listbox + option ids", () => {
      render(
        <>
          <PeriodNavigator periods={PERIODS} />
          <PeriodNavigator periods={PERIODS} />
        </>,
      );
      const triggers = screen.getAllByRole("combobox", {
        name: "Select reporting period",
      });
      expect(triggers).toHaveLength(2);
      const firstListboxId = triggers[0]?.getAttribute("aria-controls");
      const secondListboxId = triggers[1]?.getAttribute("aria-controls");
      expect(firstListboxId).toBeTruthy();
      expect(secondListboxId).toBeTruthy();
      expect(firstListboxId).not.toBe(secondListboxId);
    });

    it("aria-activedescendant resolves to an option inside the trigger's own listbox", () => {
      render(<PeriodNavigator periods={PERIODS} />);
      const trigger = getTrigger();
      fireEvent.click(trigger);
      const listbox = screen.getByRole("listbox");
      const activeId = trigger.getAttribute("aria-activedescendant") ?? "";
      expect(activeId).not.toBe("");
      // The active option id must live inside THIS trigger's listbox, and the
      // listbox id must be the one the trigger controls.
      expect(listbox.id).toBe(trigger.getAttribute("aria-controls"));
      const activeOption = within(listbox)
        .getAllByRole("option")
        .find((opt) => opt.id === activeId);
      expect(activeOption).toBeDefined();
    });

    it("Home and End move the active option to the first and last period", () => {
      navigationState.pathname = "/reporter/report/2026-W16";
      render(<PeriodNavigator periods={PERIODS} />);
      const trigger = getTrigger();
      fireEvent.click(trigger);
      const initialActiveId =
        trigger.getAttribute("aria-activedescendant") ?? "";
      const optionPrefix = initialActiveId.slice(
        0,
        initialActiveId.lastIndexOf("-") + 1,
      );
      expect(optionPrefix).not.toBe("");
      fireEvent.keyDown(trigger, { key: "End" });
      expect(trigger.getAttribute("aria-activedescendant")).toBe(
        `${optionPrefix}${PERIODS.length - 1}`,
      );
      fireEvent.keyDown(trigger, { key: "Home" });
      expect(trigger.getAttribute("aria-activedescendant")).toBe(
        `${optionPrefix}0`,
      );
    });

    it("emits no active-descendant and keeps a valid anchor when there are no periods", () => {
      render(<PeriodNavigator periods={[]} />);
      const trigger = getTrigger();
      fireEvent.click(trigger);

      expect(trigger.getAttribute("aria-activedescendant")).toBeNull();
      fireEvent.keyDown(trigger, { key: "ArrowDown" });
      fireEvent.keyDown(trigger, { key: "End" });
      expect(trigger.getAttribute("aria-activedescendant")).toBeNull();
    });
  });

  // Submitted marker is opt-in via showLeadSubmissionMarkers + leadSubmittedAt,
  // sourced ONLY from the current lead's section submittedAt.
  describe("lead submission markers", () => {
    const SUBMITTED_AT = new Date("2026-04-22T17:42:00.000Z");

    // R30: the marker moved out of the trigger (it duplicated the header badge
    // for the same displayed period); it still marks the period in the listbox.
    it("marks the selected period inside the open listbox, not the trigger", () => {
      render(
        <PeriodNavigator
          periods={PERIODS}
          showLeadSubmissionMarkers
          leadSubmittedAt={SUBMITTED_AT}
        />,
      );
      expect(
        within(getTrigger()).queryByText("Submitted"),
      ).not.toBeInTheDocument();

      fireEvent.click(getTrigger());
      expect(
        within(
          screen.getByRole("option", { name: /Apr 21–27, 2026/ }),
        ).getByText("Submitted"),
      ).toBeInTheDocument();
    });

    it("keeps the compact trigger width with submission markers enabled", () => {
      render(
        <PeriodNavigator
          periods={PERIODS}
          showLeadSubmissionMarkers
          leadSubmittedAt={SUBMITTED_AT}
        />,
      );

      const navigation = screen.getByRole("group", {
        name: "Period navigation (swipe left/right or use arrows)",
      });
      const triggerContainer = getTrigger().parentElement;

      expect(triggerContainer?.className).not.toContain("md:w-[32ch]");
      expect(triggerContainer?.className).toContain("md:w-[24ch]");
      expect(triggerContainer?.className).toContain("flex-1");
      expect(navigation.className).toContain("basis-full");
      expect(navigation.className).toContain("md:basis-auto");
      expect(getTrigger()).toHaveTextContent("Apr 21–27, 2026 (Current)");
    });

    it("does not show the submitted marker when the flag is off (head/viewer)", () => {
      render(
        <PeriodNavigator periods={PERIODS} leadSubmittedAt={SUBMITTED_AT} />,
      );
      fireEvent.click(getTrigger());
      expect(screen.queryByText("Submitted")).not.toBeInTheDocument();
    });

    it("does not show the submitted marker when submittedAt is null even if enabled", () => {
      render(
        <PeriodNavigator
          periods={PERIODS}
          showLeadSubmissionMarkers
          leadSubmittedAt={null}
        />,
      );
      expect(screen.queryByText("Submitted")).not.toBeInTheDocument();
    });
  });
});
