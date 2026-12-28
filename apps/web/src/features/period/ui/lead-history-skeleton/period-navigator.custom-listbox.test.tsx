// PeriodNavigator tests pin shareable path-segment URLs and custom addressed
// paths; the listbox keeps archived options compatible with neutral badges.
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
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
import { PeriodListboxPanel } from "./period-listbox-panel";
import { PeriodNavigator } from "./period-navigator";
import { getTrigger, PERIODS, SCHEDULED_PERIODS } from "./period-navigator.fixtures";

describe("PeriodNavigator (lead)", () => {
  beforeEach(() => {
    replace.mockReset();
    push.mockReset();
    navigationState.searchParams = new URLSearchParams();
    navigationState.pathname = "/reporter/report";
  });

  describe("custom listbox", () => {
    it("enters like the shared lists, which reduced motion turns off", () => {
      render(<PeriodNavigator periods={PERIODS} />);
      fireEvent.click(getTrigger());

      expect(screen.getByRole("listbox")).toHaveClass("animate-layer-in", "origin-top");
      // The layer comes from the token, above dialogs and sheets.
      expect(screen.getByRole("listbox")).toHaveClass("z-[var(--layer-popover)]");
      expect(screen.getByRole("listbox")).not.toHaveClass("z-50");
    });

    it("grows from its lower edge when it opens above the trigger", () => {
      render(
        <PeriodListboxPanel
          options={[]}
          selectedId={undefined}
          activeIdx={0}
          pos={{ bottom: 40, left: 0, width: 200 }}
          panelRef={createRef()}
          listboxId="periods"
          optionIdPrefix="period-"
          onHover={vi.fn()}
          onSelect={vi.fn()}
          onKeyDown={vi.fn()}
        />,
      );

      expect(screen.getByRole("listbox")).toHaveClass("origin-bottom");
    });

    it.each(["Enter", " "])(
      "clamps the active descendant after options shrink and selects it with %j",
      (key) => {
        const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
        const { rerender } = render(<PeriodNavigator periods={PERIODS} />);
        const trigger = getTrigger();
        trigger.focus();
        fireEvent.click(trigger);
        fireEvent.keyDown(trigger, { key: "End" });
        const removedOption = screen.getByRole("option", {
          name: /Apr 7–13, 2026/,
        });
        expect(trigger).toHaveAttribute("aria-activedescendant", removedOption.id);
        scrollIntoView.mockClear();

        rerender(<PeriodNavigator periods={PERIODS.slice(0, 2)} />);

        const remainingOption = screen.getByRole("option", {
          name: /Apr 14–20, 2026/,
        });
        expect(trigger).toHaveAttribute("aria-activedescendant", remainingOption.id);
        expect(scrollIntoView.mock.contexts).toContain(remainingOption);
        expect(trigger).toHaveFocus();
        fireEvent.keyDown(trigger, { key });
        expect(push).toHaveBeenCalledExactlyOnceWith("/reporter/report/2026-W16");
        expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
      },
    );

    it.each([
      { periods: PERIODS, shrink: "3 to 2", key: "Enter" },
      { periods: PERIODS, shrink: "3 to 2", key: " " },
      { periods: SCHEDULED_PERIODS, shrink: "4 to 2", key: "Enter" },
      { periods: SCHEDULED_PERIODS, shrink: "4 to 2", key: " " },
    ])("moves up once after options shrink $shrink and selects with $key", ({ periods, key }) => {
      navigationState.pathname = "/reporter/report/2026-W16";
      const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
      const { rerender } = render(<PeriodNavigator periods={periods} />);
      const trigger = getTrigger();
      trigger.focus();
      fireEvent.click(trigger);
      fireEvent.keyDown(trigger, { key: "End" });
      expect(trigger).toHaveAttribute(
        "aria-activedescendant",
        screen.getByRole("option", { name: /Apr 7–13, 2026/ }).id,
      );

      rerender(<PeriodNavigator periods={PERIODS.slice(0, 2)} />);
      expect(trigger).toHaveAttribute(
        "aria-activedescendant",
        screen.getByRole("option", { name: /Apr 14–20, 2026/ }).id,
      );
      scrollIntoView.mockClear();

      fireEvent.keyDown(trigger, { key: "ArrowUp" });

      const firstOption = screen.getByRole("option", {
        name: /Apr 21–27, 2026/,
      });
      expect(trigger).toHaveAttribute("aria-activedescendant", firstOption.id);
      expect(scrollIntoView.mock.contexts).toContain(firstOption);
      expect(trigger).toHaveFocus();
      fireEvent.keyDown(trigger, { key });
      expect(push).toHaveBeenCalledExactlyOnceWith("/reporter/report/2026-W17");
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });

    it("removes the active descendant when an open list becomes empty", () => {
      const { rerender } = render(<PeriodNavigator periods={PERIODS} />);
      const trigger = getTrigger();
      fireEvent.click(trigger);
      fireEvent.keyDown(trigger, { key: "End" });

      rerender(<PeriodNavigator periods={[]} />);

      expect(screen.queryByRole("option")).not.toBeInTheDocument();
      expect(trigger).not.toHaveAttribute("aria-activedescendant");
      for (const key of ["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "]) {
        fireEvent.keyDown(trigger, { key });
      }
      expect(trigger).not.toHaveAttribute("aria-activedescendant");
      expect(push).not.toHaveBeenCalled();
    });

    it("bounds the portaled panel at the right gutter on open and resize", async () => {
      const viewport = vi.spyOn(window, "innerWidth", "get");
      viewport.mockReturnValue(320);
      render(<PeriodNavigator periods={PERIODS} />);
      const trigger = getTrigger();
      vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue(new DOMRect(250, 20, 60, 40));

      fireEvent.click(trigger);

      const panel = screen.getByRole("listbox");
      expect(panel).toHaveStyle({
        left: "244px",
        top: "64px",
        "min-width": "60px",
      });
      expect(panel.style.maxWidth).toBe("calc(100vw - 2rem)");
      expect(panel.parentElement).toBe(document.body);

      viewport.mockReturnValue(280);
      fireEvent(window, new Event("resize"));

      await waitFor(() => {
        expect(panel).toHaveStyle({ left: "204px" });
      });
    });

    // offsetWidth is the layout width; the rect is shrunk by the entrance scale.
    it("keeps a panel that is still entering inside the right gutter", () => {
      vi.spyOn(window, "innerWidth", "get").mockReturnValue(320);
      render(<PeriodNavigator periods={PERIODS} />);
      const trigger = getTrigger();
      vi.spyOn(trigger, "getBoundingClientRect").mockReturnValue(new DOMRect(250, 20, 60, 40));
      fireEvent.click(trigger);
      const panel = screen.getByRole("listbox");
      Object.defineProperty(panel, "offsetWidth", { value: 288 });
      vi.spyOn(panel, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 273.6, 100));

      fireEvent(window, new Event("resize"));

      expect(panel).toHaveStyle({ left: "16px" });
    });

    it("trigger exposes the combobox a11y contract and starts closed", () => {
      render(<PeriodNavigator periods={PERIODS} />);
      const trigger = getTrigger();
      expect(trigger).toHaveAttribute("aria-haspopup", "listbox");
      expect(trigger).toHaveAttribute("aria-expanded", "false");
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });

    it("opens the listbox on trigger click and renders an option per period", () => {
      render(<PeriodNavigator periods={PERIODS} />);
      fireEvent.click(getTrigger());
      expect(getTrigger()).toHaveAttribute("aria-expanded", "true");
      expect(screen.getByRole("listbox")).toBeInTheDocument();
      const options = screen.getAllByRole("option");
      expect(options).toHaveLength(PERIODS.length);
      // Each option row floors at the touch target below `md`; jsdom cannot
      // evaluate media queries, so the class assertion is the teeth.
      for (const option of options) {
        expect(option.className).toContain("max-md:min-h-[var(--touch-target-min)]");
      }
    });

    it("opens on ArrowDown from the keyboard", () => {
      render(<PeriodNavigator periods={PERIODS} />);
      fireEvent.keyDown(getTrigger(), { key: "ArrowDown" });
      expect(screen.getByRole("listbox")).toBeInTheDocument();
    });

    it("the current period is marked aria-selected", () => {
      render(<PeriodNavigator periods={PERIODS} />);
      fireEvent.click(getTrigger());
      const selected = screen.getByRole("option", {
        name: /Apr 21–27, 2026 \(Current\)/,
      });
      expect(selected).toHaveAttribute("aria-selected", "true");
    });

    it("archived options carry the neutral Archived badge (no text prefix)", () => {
      render(<PeriodNavigator periods={PERIODS} />);
      fireEvent.click(getTrigger());
      const archivedOption = screen.getByRole("option", {
        name: /Apr 7–13, 2026/,
      });
      expect(within(archivedOption).getByText("Archived")).toBeInTheDocument();
      // The current label never carries an "[Archived]" bracketed prefix.
      expect(archivedOption.textContent).not.toContain("[Archived]");
    });

    it("selecting an option via click pushes the addressed URL and closes", () => {
      render(<PeriodNavigator periods={PERIODS} />);
      fireEvent.click(getTrigger());
      fireEvent.click(screen.getByRole("option", { name: /Apr 14–20, 2026/ }));
      expect(push).toHaveBeenCalledWith("/reporter/report/2026-W16");
      expect(replace).not.toHaveBeenCalled();
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });

    it("ArrowDown then Enter selects the next option", () => {
      // Open anchored on the current period (index 0); ArrowDown → index 1.
      render(<PeriodNavigator periods={PERIODS} />);
      const trigger = getTrigger();
      fireEvent.click(trigger);
      fireEvent.keyDown(trigger, { key: "ArrowDown" });
      fireEvent.keyDown(trigger, { key: "Enter" });
      expect(push).toHaveBeenCalledWith("/reporter/report/2026-W16");
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });

    it("re-selecting the already-selected period does not navigate (inert, matches native select)", () => {
      // A single-option fallback navigator (viewer /reports/[reportId], lead
      // preview) must be inert: re-picking the current period is a no-op, the
      // same as a native <select> re-selecting its current option. Otherwise
      // the head urlBuilder would jump viewer/lead surfaces to /head/report.
      render(<PeriodNavigator periods={PERIODS.slice(0, 1)} />);
      const trigger = getTrigger();
      fireEvent.click(trigger);
      fireEvent.click(screen.getByRole("option", { name: /Apr 21–27, 2026/ }));
      expect(push).not.toHaveBeenCalled();
      // The listbox still closes.
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    });

    it("Escape closes the listbox without navigating", () => {
      render(<PeriodNavigator periods={PERIODS} />);
      const trigger = getTrigger();
      fireEvent.click(trigger);
      expect(screen.getByRole("listbox")).toBeInTheDocument();
      fireEvent.keyDown(trigger, { key: "Escape" });
      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
      expect(push).not.toHaveBeenCalled();
    });

    it("Escape closes the listbox and restores focus to the trigger", () => {
      render(<PeriodNavigator periods={PERIODS} />);
      const trigger = getTrigger();
      trigger.focus();
      fireEvent.click(trigger);
      expect(screen.getByRole("listbox")).toBeInTheDocument();

      fireEvent.keyDown(trigger, { key: "Escape" });

      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
      expect(document.activeElement).toBe(trigger);
    });

    it.each([
      { shift: false, neighbor: "Next period" },
      { shift: true, neighbor: "Previous period" },
    ])("lets focus leave the open trigger with Tab (shift=$shift)", async ({ shift, neighbor }) => {
      const user = userEvent.setup();
      navigationState.pathname = "/reporter/report/2026-W16";
      render(<PeriodNavigator periods={PERIODS} />);
      const trigger = getTrigger();
      await user.click(trigger);
      expect(screen.getByRole("listbox")).toBeInTheDocument();

      await user.tab({ shift });

      expect(screen.getByRole("button", { name: neighbor })).toHaveFocus();
      expect(screen.getByRole("listbox")).toBeInTheDocument();

      await user.keyboard("{Escape}");

      expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
    });

    it("scrolls the active option into view on ArrowDown", () => {
      // scrollIntoView is a global no-op stub (jsdom omits it); spy on it so
      // the hook's keep-active-option-visible effect is observable.
      const scrollIntoView = vi
        .spyOn(Element.prototype, "scrollIntoView")
        .mockImplementation(() => undefined);
      try {
        render(<PeriodNavigator periods={PERIODS} />);
        const trigger = getTrigger();
        fireEvent.click(trigger);
        scrollIntoView.mockClear();

        fireEvent.keyDown(trigger, { key: "ArrowDown" });

        expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
      } finally {
        scrollIntoView.mockRestore();
      }
    });
  });

  describe("swipe navigation", () => {
    it.each([
      { delta: 100, target: "/reporter/report/2026-W15" },
      { delta: -100, target: "/reporter/report/2026-W17" },
    ])("moves one week from the open split picker to $target", ({ delta, target }) => {
      navigationState.pathname = "/reporter/report/2026-W16";
      render(
        <>
          <PeriodNavigator parts="arrows" periods={PERIODS} />
          <PeriodNavigator parts="picker" periods={PERIODS} />
        </>,
      );
      fireEvent.click(getTrigger());
      const panel = screen.getByRole("listbox");
      fireEvent.touchStart(panel, { touches: [{ clientX: 150, clientY: 100 }] });
      fireEvent.touchEnd(panel, { changedTouches: [{ clientX: 150 + delta, clientY: 100 }] });
      expect(push).toHaveBeenCalledExactlyOnceWith(target);
    });

    it.each([
      { deltaX: -50, deltaY: 0, target: "/reporter/report/2026-W17" },
      { deltaX: 50, deltaY: 10, target: "/reporter/report/2026-W15" },
      { deltaX: -49, deltaY: 0, target: null },
      { deltaX: 49, deltaY: 0, target: null },
      { deltaX: -80, deltaY: 100, target: null },
      { deltaX: 80, deltaY: -100, target: null },
      { deltaX: -60, deltaY: 60, target: null },
      { deltaX: 60, deltaY: -60, target: null },
    ])(
      "handles displacement ($deltaX, $deltaY) without treating vertical scroll as navigation",
      ({ deltaX, deltaY, target }) => {
        navigationState.pathname = "/reporter/report/2026-W16";
        render(<PeriodNavigator periods={PERIODS} />);
        const navigation = screen.getByRole("group", {
          name: "Period navigation (swipe left/right or use arrows)",
        });

        fireEvent.touchStart(navigation, {
          touches: [{ clientX: 100, clientY: 100 }],
        });
        fireEvent.touchEnd(navigation, {
          changedTouches: [{ clientX: 100 + deltaX, clientY: 100 + deltaY }],
        });

        if (target === null) expect(push).not.toHaveBeenCalled();
        else expect(push).toHaveBeenCalledExactlyOnceWith(target);
      },
    );

    it("consumes the touch start once and ignores incomplete gestures", () => {
      navigationState.pathname = "/reporter/report/2026-W16";
      render(<PeriodNavigator periods={PERIODS} />);
      const navigation = screen.getByRole("group", {
        name: "Period navigation (swipe left/right or use arrows)",
      });
      const end = { changedTouches: [{ clientX: 0, clientY: 100 }] };
      fireEvent.touchEnd(navigation, end);
      fireEvent.touchStart(navigation, { touches: [] });
      fireEvent.touchEnd(navigation, end);
      fireEvent.touchStart(navigation, {
        touches: [{ clientX: 100, clientY: 100 }],
      });
      fireEvent.touchEnd(navigation, { changedTouches: [] });
      fireEvent.touchEnd(navigation, end);
      expect(push).not.toHaveBeenCalled();

      fireEvent.touchStart(navigation, {
        touches: [{ clientX: 100, clientY: 100 }],
      });
      fireEvent.touchEnd(navigation, end);
      fireEvent.touchEnd(navigation, end);
      expect(push).toHaveBeenCalledExactlyOnceWith("/reporter/report/2026-W17");
    });
  });

  it("trigger shows the (Current) suffix for the current period; no week/period numbering", () => {
    render(<PeriodNavigator periods={PERIODS} />);
    const trigger = getTrigger();
    expect(trigger).toHaveTextContent("Apr 21–27, 2026 (Current)");
    expect(trigger.textContent).not.toContain("Period");
    expect(trigger.textContent).not.toContain("Week");
  });

  it("trigger shows the bare date range for a past period (no suffix)", () => {
    navigationState.pathname = "/reporter/report/2026-W16";
    render(<PeriodNavigator periods={PERIODS} />);
    expect(getTrigger()).toHaveTextContent("Apr 14–20, 2026");
  });

  it("labels an addressed scheduled period without moving the Current marker", () => {
    navigationState.pathname = "/head/report/2026-W18";
    render(
      <PeriodNavigator
        periods={SCHEDULED_PERIODS}
        urlBuilder={(periodId) => `/head/report/${periodId}`}
      />,
    );

    expect(getTrigger()).toHaveTextContent("Apr 28–May 4, 2026 (Scheduled)");
    expect(getTrigger()).not.toHaveTextContent("(Current)");

    fireEvent.click(getTrigger());
    expect(
      screen.getByRole("option", {
        name: /Apr 21–27, 2026 \(Current\)/,
      }),
    ).toHaveAttribute("aria-selected", "false");
    expect(
      screen.getByRole("option", {
        name: /Apr 28–May 4, 2026 \(Scheduled\)/,
      }),
    ).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByRole("button", { name: "Previous period" }));
    fireEvent.click(screen.getByRole("button", { name: "Next period" }));
    expect(push).toHaveBeenNthCalledWith(1, "/head/report/2026-W16");
    expect(push).toHaveBeenNthCalledWith(2, "/head/report/2026-W17");
  });

  it("keeps the full period label as a tooltip without a Submitted badge (R01/R30)", () => {
    render(
      <PeriodNavigator
        periods={PERIODS}
        showLeadSubmissionMarkers
        leadSubmittedAt="2026-04-20T10:00:00.000Z"
      />,
    );
    const trigger = getTrigger();
    expect(within(trigger).queryByText("Submitted")).not.toBeInTheDocument();
    expect(trigger).toHaveAttribute("title", expect.stringContaining("(Current)"));
  });

  it("trigger shows the Archived badge when the selected period is archived", () => {
    navigationState.pathname = "/reporter/report/2026-W15";
    render(<PeriodNavigator periods={PERIODS} />);
    const trigger = getTrigger();
    expect(within(trigger).getByText("Archived")).toBeInTheDocument();
    expect(trigger).toHaveTextContent("Apr 7–13, 2026");
  });

  it("initial render reflects the path-segment reportId", () => {
    navigationState.pathname = "/reporter/report/2026-W15";
    render(<PeriodNavigator periods={PERIODS} />);
    expect(getTrigger()).toHaveTextContent("Apr 7–13, 2026");
  });
});
