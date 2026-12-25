// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  search: "queue=pending&risks=1&scope=lead",
  push: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/head/dashboard",
  useRouter: () => ({ push: navigation.push }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

import { useDashboardViewState } from "../../../../shared/lib/navigation/dashboard-view-state";

function Harness() {
  const view = useDashboardViewState();
  return (
    <div>
      <output data-testid="state">{`${view.queueFilter ?? "none"}|${String(view.risksExpanded)}`}</output>
      <output data-testid="queue-href">{view.queueHref}</output>
      <output data-testid="risks-href">{view.risksHref}</output>
      <button
        type="button"
        onClick={() => {
          view.setRisksExpanded(false);
        }}
      >
        collapse risks
      </button>
    </div>
  );
}

describe("useDashboardViewState", () => {
  beforeEach(() => {
    navigation.search = "queue=pending&risks=1&scope=lead";
    navigation.push.mockClear();
  });

  it("reads the filter and expansion from the page address", () => {
    render(<Harness />);

    expect(screen.getByTestId("state")).toHaveTextContent("pending|true");
    expect(screen.getByTestId("queue-href")).toHaveTextContent(
      "/head/dashboard?risks=1&scope=lead",
    );
    expect(screen.getByTestId("risks-href")).toHaveTextContent(
      "/head/dashboard?queue=pending&scope=lead",
    );
  });

  it("pushes history entries that preserve unrelated query context", () => {
    render(<Harness />);

    fireEvent.click(screen.getByRole("button", { name: "collapse risks" }));
    expect(navigation.push).toHaveBeenCalledWith("/head/dashboard?queue=pending&scope=lead", {
      scroll: false,
    });
  });

  it("offers links to add the filter and expansion when absent", () => {
    navigation.search = "scope=lead";
    render(<Harness />);

    expect(screen.getByTestId("state")).toHaveTextContent("none|false");
    expect(screen.getByTestId("queue-href")).toHaveTextContent(
      "/head/dashboard?scope=lead&queue=pending",
    );
    expect(screen.getByTestId("risks-href")).toHaveTextContent(
      "/head/dashboard?scope=lead&risks=1",
    );
  });
});
