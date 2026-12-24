import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import {
  DocumentActionGroup,
  ReportToolbar,
  ReportToolbarCenterLabel,
  StickyWeekTabsProvider,
  useStickyWeekTabsRef,
} from "./report-toolbar";

function WeekTabsProbe() {
  const ref = useStickyWeekTabsRef();
  return <div ref={ref} data-testid="week-tabs" className="overview-week-tabs" />;
}

function ToolbarWithWeekTabs({ showTabs }: { readonly showTabs: boolean }) {
  return (
    <StickyWeekTabsProvider>
      <ReportToolbar sticky contextControls={<span>Ctx</span>} />
      {showTabs ? <WeekTabsProbe /> : null}
    </StickyWeekTabsProvider>
  );
}

describe("ReportToolbar", () => {
  it("renders the context controls in a single labeled bar", () => {
    render(<ReportToolbar contextControls={<button type="button">Edit</button>} />);
    const contextBar = screen.getByRole("group", { name: "Context controls" });
    expect(contextBar).toContainElement(screen.getByRole("button", { name: "Edit" }));
    // report-toolbar-layout: document actions no longer live in the bordered
    // toolbar — they render on the page header line via DocumentActionGroup.
    expect(screen.queryByRole("group", { name: "Document actions" })).toBeNull();
  });

  it("returns nothing when no context controls are passed", () => {
    const { container } = render(<ReportToolbar />);
    expect(container.firstChild).toBeNull();
  });

  it("keeps the bordered frame and wraps controls at narrow widths", () => {
    render(<ReportToolbar contextControls={<span>Ctx</span>} />);
    const contextBar = screen.getByRole("group", { name: "Context controls" });
    expect(contextBar.dataset.testid).toBe("report-toolbar");
    expect(contextBar.className).toContain("rounded-");
    expect(contextBar.className).toContain("flex-wrap");
    expect(contextBar.className).not.toContain("overflow-x-auto");
  });

  it("default render is non-sticky (no sticky positioning class)", () => {
    render(<ReportToolbar contextControls={<span>Ctx</span>} />);
    const contextBar = screen.getByRole("group", { name: "Context controls" });
    expect(contextBar.className).not.toContain("sticky");
    // Resting frame keeps the translucent surface; no opaque/elevated bits.
    expect(contextBar.className).toContain("bg-[var(--color-surface-hover)]/70");
    expect(contextBar.className).not.toContain("shadow-md");
  });

  it("sticky variant pins to the top with an opaque, elevated surface", () => {
    render(<ReportToolbar sticky contextControls={<span>Ctx</span>} />);
    const contextBar = screen.getByRole("group", { name: "Context controls" });
    // Pinned positioning + a z-index below the NavBar dropdown layer (z-30).
    expect(contextBar.className).toContain("sticky");
    expect(contextBar.className).toContain("md:sticky");
    expect(contextBar.dataset.stickyToolbar).toBe("true");
    expect(contextBar.className).toContain("md:top-0");
    expect(contextBar.className).toContain("md:z-20");
    expect(contextBar.className).toContain("top-0");
    expect(contextBar.className).toContain("z-20");
    // Opaque background (no /70) so scrolling content cannot bleed through,
    // plus a shadow elevation cue.
    expect(contextBar.className).toContain("bg-[var(--color-surface-hover)]");
    expect(contextBar.className).not.toContain("bg-[var(--color-surface-hover)]/70");
    expect(contextBar.className).toContain("shadow-md");
  });
});

describe("DocumentActionGroup", () => {
  it("wraps document actions in a labeled group that wraps at narrow widths", () => {
    render(
      <DocumentActionGroup>
        <button type="button">Submit</button>
      </DocumentActionGroup>,
    );
    const group = screen.getByRole("group", { name: "Document actions" });
    expect(group).toContainElement(screen.getByRole("button", { name: "Submit" }));
    // Header line wraps so no document action is clipped (no overflow clip).
    expect(group.className).toContain("flex-wrap");
  });

  it("publishes the measured sticky height as the scroll offset and clears it on unmount", () => {
    let notify: () => void = () => undefined;
    vi.stubGlobal(
      "ResizeObserver",
      vi.fn(function (cb: () => void) {
        notify = cb;
        return { observe: () => undefined, disconnect: () => undefined };
      }),
    );
    const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(50);
    const root = document.documentElement;
    const { unmount } = render(<ReportToolbar sticky contextControls={<span>Ctx</span>} />);
    expect(root.style.getPropertyValue("--sticky-toolbar-offset")).toBe("66px");
    height.mockReturnValue(90);
    notify();
    expect(root.style.getPropertyValue("--sticky-toolbar-offset")).toBe("106px");
    unmount();
    expect(root.style.getPropertyValue("--sticky-toolbar-offset")).toBe("");
    height.mockRestore();
    vi.unstubAllGlobals();
  });

  it("includes the sticky week tabs height in the offset at every width", () => {
    let notify: () => void = () => undefined;
    const observedTargets: Element[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      vi.fn(function (cb: () => void) {
        notify = cb;
        return {
          observe: (target: Element) => {
            observedTargets.push(target);
          },
          unobserve: () => undefined,
          disconnect: () => undefined,
        };
      }),
    );
    const mutationObserver = vi.fn();
    vi.stubGlobal(
      "MutationObserver",
      vi.fn(function () {
        mutationObserver();
        return {
          observe: () => {
            mutationObserver();
          },
          disconnect: () => undefined,
        };
      }),
    );
    let matchMediaMatches = false;
    const mediaListeners: ((e: { matches: boolean }) => void)[] = [];
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: matchMediaMatches,
      media: query,
      addEventListener: (_ev: string, cb: (e: { matches: boolean }) => void) => {
        mediaListeners.push(cb);
      },
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }));

    const height = vi.spyOn(HTMLElement.prototype, "offsetHeight", "get");
    height.mockImplementation(() => {
      const measured: unknown = height.mock.contexts.at(-1);
      const isWeekTabs = measured instanceof HTMLElement && measured.dataset.testid === "week-tabs";
      return isWeekTabs ? 56 : 108;
    });
    const root = document.documentElement;

    // Mobile: the toolbar is not sticky, but the week tabs stick at the top.
    const { rerender, unmount } = render(<ToolbarWithWeekTabs showTabs />);
    const tabs = screen.getByTestId("week-tabs");
    expect(observedTargets).toContain(tabs);
    expect(root.style.getPropertyValue("--sticky-toolbar-offset")).toBe("72px");
    expect(root.style.getPropertyValue("--sticky-toolbar-height")).toBe("");

    // Desktop: toolbar and tabs both stick and both count.
    matchMediaMatches = true;
    for (const listener of mediaListeners) {
      listener({ matches: true });
    }
    notify();
    expect(root.style.getPropertyValue("--sticky-toolbar-offset")).toBe("180px");
    expect(root.style.getPropertyValue("--sticky-toolbar-height")).toBe("108px");

    // Tabs removed: only the toolbar remains.
    rerender(<ToolbarWithWeekTabs showTabs={false} />);
    expect(root.style.getPropertyValue("--sticky-toolbar-offset")).toBe("124px");
    expect(mutationObserver).not.toHaveBeenCalled();

    // Back to mobile: nothing sticky is measured.
    matchMediaMatches = false;
    for (const listener of mediaListeners) {
      listener({ matches: false });
    }
    notify();
    expect(root.style.getPropertyValue("--sticky-toolbar-offset")).toBe("16px");
    expect(root.style.getPropertyValue("--sticky-toolbar-height")).toBe("");

    unmount();
    expect(root.style.getPropertyValue("--sticky-toolbar-offset")).toBe("");
    height.mockRestore();
    vi.unstubAllGlobals();
  });
});

describe("ReportToolbarCenterLabel (R19)", () => {
  it("stacks label and detail below md and shows the separator only inline", () => {
    const { container } = render(
      <ReportToolbarCenterLabel label="Department" detail="Live review" />,
    );
    expect(container.firstElementChild).toHaveClass("flex-col", "md:flex-row");
    const separator = screen.getByText("\u00B7");
    expect(separator).toHaveClass("hidden", "md:inline");
    expect(separator).toHaveAttribute("aria-hidden", "true");
  });
});
