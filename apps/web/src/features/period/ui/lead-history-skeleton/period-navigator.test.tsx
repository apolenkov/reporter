// PeriodNavigator tests pin shareable path-segment URLs and custom addressed
// paths; the listbox keeps archived options compatible with neutral badges.
import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";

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
import { I18nProvider } from "../../../../i18n/provider";
import { PeriodNavigator } from "./period-navigator";
import { getTrigger, PERIODS } from "./period-navigator.fixtures";

describe("PeriodNavigator (lead)", () => {
  beforeEach(() => {
    replace.mockReset();
    push.mockReset();
    navigationState.searchParams = new URLSearchParams();
    navigationState.pathname = "/reporter/report";
  });

  it.each([1, 2])("does not navigate on mouse button %s", (button) => {
    render(<PeriodNavigator periods={PERIODS} />);
    fireEvent.click(getTrigger());
    fireEvent.mouseDown(screen.getByRole("option", { name: /Apr 14–20, 2026/ }), { button });
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("listbox")).toBeVisible();
  });

  it("selects once through a complete primary click and through click-only activation", async () => {
    const { unmount } = render(<PeriodNavigator periods={PERIODS} />);
    await userEvent.click(getTrigger());
    await userEvent.click(screen.getByRole("option", { name: /Apr 14–20, 2026/ }));
    expect(push).toHaveBeenCalledExactlyOnceWith("/reporter/report/2026-W16");
    unmount();
    push.mockClear();
    render(<PeriodNavigator periods={PERIODS} />);
    fireEvent.click(getTrigger());
    fireEvent.click(screen.getByRole("option", { name: /Apr 14–20, 2026/ }));
    expect(push).toHaveBeenCalledExactlyOnceWith("/reporter/report/2026-W16");
  });

  it("bounds the open panel vertically for a bottom trigger and recomputes on resize", () => {
    onTestFinished(() => {
      vi.unstubAllGlobals();
    });
    vi.stubGlobal("innerHeight", 200);
    render(<PeriodNavigator periods={PERIODS} />);
    const trigger = getTrigger();
    const rect = {
      x: 100,
      y: 160,
      top: 160,
      bottom: 190,
      left: 100,
      right: 160,
      width: 60,
      height: 30,
      toJSON: () => ({}),
    };
    vi.spyOn(trigger, "getBoundingClientRect").mockImplementation(() => rect);
    fireEvent.click(trigger);
    const panel = screen.getByRole("listbox");
    const height = Number.parseFloat(panel.style.maxHeight);
    const top = Number.parseFloat(panel.style.top);
    const bottom = Number.parseFloat(panel.style.bottom);
    expect((Number.isNaN(top) ? 200 - bottom - height : top) + height).toBeLessThanOrEqual(184);
    expect(height).toBeGreaterThan(0);
    vi.stubGlobal("innerHeight", 140);
    rect.y = 100;
    rect.top = 100;
    rect.bottom = 130;
    fireEvent(window, new Event("resize"));
    const resizedHeight = Number.parseFloat(panel.style.maxHeight);
    const resizedBottom = Number.parseFloat(panel.style.bottom);
    expect(140 - resizedBottom - resizedHeight).toBeGreaterThanOrEqual(16);
    expect(resizedBottom).toBeGreaterThanOrEqual(16);
    expect(resizedHeight).toBeGreaterThan(0);
    vi.unstubAllGlobals();
  });

  describe("a11y — decorative SVG aria-hidden", () => {
    it("ChevronLeft SVG in Previous button has aria-hidden='true'", () => {
      render(<PeriodNavigator periods={PERIODS} />);
      const prevButton = screen.getByRole("button", {
        name: "Previous period",
      });
      expect(prevButton.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    });

    it("ChevronRight SVG in Next button has aria-hidden='true'", () => {
      render(<PeriodNavigator periods={PERIODS} />);
      const nextButton = screen.getByRole("button", { name: "Next period" });
      expect(nextButton.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    });

    it("ChevronRight SVG in trigger decorator span has aria-hidden='true'", () => {
      const { container } = render(<PeriodNavigator periods={PERIODS} />);
      const decoratorSpan = container.querySelector(".pointer-events-none svg");
      expect(decoratorSpan).toHaveAttribute("aria-hidden", "true");
    });

    it("trigger decorator is a combobox caret, not a next-period chevron", () => {
      const { container } = render(<PeriodNavigator periods={PERIODS} />);
      const decorator = container.querySelector(".pointer-events-none");
      // Right-pointing chevron (M9 18l6-6-6-6) belongs to the Next button;
      // inside the pill it reads as "already at the end" next to Next.
      expect(decorator?.querySelector('path[d="M9 18l6-6-6-6"]')).toBeNull();
      expect(decorator?.querySelector('path[d="M6 9l6 6 6-6"]')).not.toBeNull();
    });

    it("all three navigator SVGs have aria-hidden='true' (closed listbox)", () => {
      // prev-button + next-button + trigger-chevron decorator = 3. The listbox
      // panel is portaled to document.body, so it is outside `container`.
      const { container } = render(<PeriodNavigator periods={PERIODS} />);
      const svgs = container.querySelectorAll("svg");
      expect(svgs).toHaveLength(3);
      svgs.forEach((svg) => {
        expect(svg).toHaveAttribute("aria-hidden", "true");
      });
    });
  });

  it("uses the short date label for narrow screens and the full label for desktop", () => {
    const current = PERIODS[0];
    if (!current) throw new Error("Expected the current period fixture");
    render(
      <PeriodNavigator
        periods={[{ ...current, shortDateRange: "Apr 21–27" }, ...PERIODS.slice(1)]}
      />,
    );
    const trigger = getTrigger();
    expect(within(trigger).getByText("Apr 21–27 (Current)")).toHaveClass("md:hidden");
    expect(within(trigger).getByText("Apr 21–27, 2026 (Current)")).toHaveClass(
      "hidden",
      "md:inline",
    );
  });

  it("keeps the full date as the option's accessible name while showing the short date", () => {
    const current = PERIODS[0];
    if (!current) throw new Error("Expected the current period fixture");
    render(
      <PeriodNavigator
        periods={[{ ...current, shortDateRange: "Apr 21–27" }, ...PERIODS.slice(1)]}
      />,
    );
    fireEvent.click(getTrigger());
    const option = screen.getByRole("option", { name: /Apr 21–27, 2026/ });
    const shortLabel = within(option).getByText("Apr 21–27 (Current)");
    expect(shortLabel).toHaveAttribute("aria-hidden", "true");
    const fullLabel = within(option).getByText("Apr 21–27, 2026 (Current)");
    expect(fullLabel).toHaveClass("sr-only", "md:not-sr-only", "md:flex-1", "md:truncate");
  });

  it("container div has role='group' with the period navigation aria-label", () => {
    render(<PeriodNavigator periods={PERIODS} />);
    expect(
      screen.getByRole("group", {
        name: "Period navigation (swipe left/right or use arrows)",
      }),
    ).toBeInTheDocument();
  });

  it("starts Russian period arrow accessible names with the visible word", () => {
    render(
      <I18nProvider initialLocale="ru">
        <PeriodNavigator periods={PERIODS} />
      </I18nProvider>,
    );

    expect(screen.getByRole("button", { name: "Назад: предыдущий период" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Вперёд: следующий период" })).toBeInTheDocument();
  });

  it("puts the week selector on its own phone row and arrows with trailing controls below", () => {
    render(
      <PeriodNavigator
        periods={PERIODS}
        trailingControls={<button type="button">Archive</button>}
      />,
    );
    const navigation = screen.getByRole("group", {
      name: "Period navigation (swipe left/right or use arrows)",
    });

    expect(navigation).toHaveClass("grid", "grid-cols-[auto_auto_minmax(0,1fr)]", "md:flex");
    expect(getTrigger().parentElement).toHaveClass("col-span-full", "row-start-1");
    expect(screen.getByRole("button", { name: "Previous period" })).toHaveClass(
      "col-start-1",
      "row-start-2",
    );
    expect(screen.getByRole("button", { name: "Next period" })).toHaveClass(
      "col-start-2",
      "row-start-2",
    );
    const archive = screen.getByRole("button", { name: "Archive" });
    expect(navigation).toContainElement(archive);
    expect(archive.parentElement).toHaveClass("col-start-3", "row-start-2");
  });

  it("uses a full compact row without growing across the desktop toolbar", () => {
    render(<PeriodNavigator periods={PERIODS} />);
    const navigation = screen.getByRole("group", {
      name: "Period navigation (swipe left/right or use arrows)",
    });
    const triggerContainer = getTrigger().parentElement;

    expect(navigation.className).toContain("max-w-full");
    expect(navigation.className).not.toContain("flex-1");
    expect(navigation.className).toContain("basis-full");
    expect(navigation.className).toContain("md:basis-auto");
    expect(triggerContainer?.className).toContain("min-w-0");
    expect(triggerContainer?.className).toContain("flex-1");
    expect(triggerContainer?.className).toContain("md:w-[24ch]");
    expect(getTrigger().className).toContain("max-md:min-h-[var(--touch-target-min)]");
    expect(getTrigger().className).toContain("max-md:min-w-[var(--touch-target-min)]");
    for (const arrow of screen.getAllByRole("button", {
      name: /period$/i,
    })) {
      expect(arrow.className).toContain("max-md:min-h-(--touch-target-min)");
      expect(arrow.className).toContain("max-md:min-w-[var(--touch-target-min)]");
      expect(arrow.querySelector("span")?.className).toContain("md:inline");
      // R46: labels must not drop again at xl — wide screens have room for text.
      expect(arrow.querySelector("span")?.className).not.toContain("xl:hidden");
    }
  });
});
