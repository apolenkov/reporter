import { act, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LeadForm } from "../shell/lead-form";
import { buildHarness } from "./lead-form.fill-from-toolbar.fixtures";

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

// Mutable so a test can drive the addressed-route path (`/reporter/report/<id>`),
// which makes LeadSlidesClient resolve inReportMode=true. Vitest allows
// `mock`-prefixed outer vars inside a hoisted vi.mock factory.
let mockPathname = "/reporter/report";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => mockPathname,
}));

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  mockPathname = "/reporter/report";
});

describe("LeadForm mutation wiring — fill-from, toolbar & reopen", () => {
  it("keeps edit-mode completion actions in the header when its observer exits", async () => {
    let notify: IntersectionObserverCallback = (_entries, _observer) =>
      undefined;
    class Observer {
      constructor(callback: IntersectionObserverCallback) {
        notify = callback;
      }
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
      takeRecords = () => [];
      root = null;
      rootMargin = "0px";
      thresholds = [0];
    }
    vi.stubGlobal("IntersectionObserver", Observer);
    const { Wrapper } = buildHarness();
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );
    await screen.findByText("Autosaved");

    expect(
      screen.getByRole("group", { name: "Header completion actions" }),
    ).toBeInTheDocument();
    act(() =>
      notify(
        [{ isIntersecting: false } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      ),
    );
    const header = screen.getByRole("group", {
      name: "Header completion actions",
    });
    expect(header).toBeInTheDocument();
    expect(
      screen.queryByRole("group", { name: "Sticky completion actions" }),
    ).toBeNull();
    expect(screen.queryByTestId("lead-sticky-completion-actions")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Submit" })).toHaveLength(1);

    act(() => {
      within(header).getByRole("button", { name: "Submit" }).click();
    });
    expect(
      await screen.findByRole("alertdialog", { name: "Confirm submission" }),
    ).toBeInTheDocument();
  });

  it("read-only past period hides mutating document actions", async () => {
    // report-toolbar-layout: a read-only past period hides the real mutating
    // document actions while the context row remains.
    const { Wrapper } = buildHarness({ byPeriodReadOnly: true });
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );
    await screen.findByText("Read-only");
    expect(screen.queryByText("Autosaved")).toBeNull();
    expect(
      screen.getByText("Read-only report and status context."),
    ).toBeInTheDocument();

    const documentActions = screen.getByRole("group", {
      name: "Document actions",
    });
    expect(screen.queryAllByRole("button", { name: /^Submit$/i })).toHaveLength(
      0,
    );
    expect(
      within(documentActions).queryByRole("button", { name: /fill from/i }),
    ).toBeNull();
    expect(within(documentActions).queryByTestId("save-now-disc")).toBeNull();
    // report-toolbar-layout: + Add is hidden alongside the other mutating
    // document actions on a read-only past period.
    expect(
      within(documentActions).queryByRole("button", { name: "+ Add" }),
    ).toBeNull();
    expect(
      screen.getByRole("group", { name: "Context controls" }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("lead-sticky-completion-actions")).toBeNull();
    expect(screen.queryByTestId("lead-submit-readiness")).toBeNull();
  });
});
