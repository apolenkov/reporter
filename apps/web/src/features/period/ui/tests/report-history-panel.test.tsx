// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import type { HistoryEntry } from "../../../report-sections";

vi.mock("../fill-from-button/lead-history-list", () => ({
  LeadHistoryList: () => <div data-testid="history-list" />,
}));
vi.mock("../fill-from-button/lead-history-sidebar", () => ({
  LeadHistoryRegularity: () => <p data-testid="history-regularity" />,
}));
vi.mock("../lead-history-skeleton/lead-history-skeleton", () => ({
  LeadHistorySkeleton: () => <div data-testid="history-skeleton" />,
}));

const openStep = vi.hoisted(() => vi.fn());

vi.mock("../../../../shared/hooks/query/use-open-setup-step", () => ({
  useOpenSetupStep: openStep,
}));

import { HistoryPanel } from "../periods-tab/report-history-panel";

describe("HistoryPanel desktop empty composition", () => {
  it("keeps the empty state without a summary rail", () => {
    render(
      <HistoryPanel
        entries={[] satisfies readonly HistoryEntry[]}
        streak={0}
        includeArchive={false}
        isLoading={false}
        failure={null}
        truncated={false}
        summaryTitle="History Summary"
        isLead={false}
      />,
    );

    expect(screen.getByTestId("history-panel-grid")).toHaveClass("flex", "flex-col");
    expect(screen.getByTestId("history-panel-list")).toHaveClass("flex", "flex-col");
    const emptyState = screen.getByTestId("history-empty-state");

    expect(emptyState).toHaveAttribute("data-slot", "empty-state");
    expect(emptyState).toHaveClass("flex-1", "items-center", "justify-center", "bg-surface-empty");
    expect(emptyState).not.toHaveClass("bg-card");
    expect(screen.queryByTestId("history-regularity")).not.toBeInTheDocument();
    expect(screen.getByText("They appear once the Head publishes a week.")).toBeInTheDocument();
  });
});

describe("HistoryPanel failed refresh", () => {
  it("keeps the complete list and says how old it is instead of calling it partial", () => {
    const retry = vi.fn();
    render(
      <HistoryPanel
        entries={[]}
        streak={0}
        includeArchive={false}
        isLoading={false}
        failure={{ staleSince: Date.now(), isRetrying: false, retry }}
        truncated={false}
        summaryTitle="History Summary"
        isLead
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledOnce();
    expect(screen.getByTestId("stale-data-notice")).toBeInTheDocument();
    expect(screen.getByTestId("history-empty-state")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("HistoryPanel empty history by role", () => {
  it.each([
    [
      "lead",
      "They appear once an Admin opens the week and you start your report.",
      "/reporter/report",
    ],
    ["head", "They appear once you publish a week.", "/head/report"],
    ["admin", "They appear once the Head publishes a week.", "/admin?tab=groups"],
    ["viewer", "They appear once the Head publishes a week.", undefined],
  ] as const)("tells a %s what fills it", (role, hint, href) => {
    openStep.mockReturnValue({ isUnknown: false, step: "groups" });
    render(
      <SessionContext.Provider
        value={{
          user: { id: "user-1", name: "Reader", email: "reader@example.com", role },
          organization: null,
          isLoading: false,
          isAuthenticated: true,
        }}
      >
        <HistoryPanel
          entries={[]}
          streak={0}
          includeArchive={false}
          isLoading={false}
          failure={null}
          truncated={false}
          summaryTitle="History Summary"
          isLead={role === "lead"}
        />
      </SessionContext.Provider>,
    );

    expect(screen.getByText(hint)).toBeInTheDocument();
    expect(screen.queryByRole("link")?.getAttribute("href")).toBe(href);
  });
});

describe("HistoryPanel failed setup snapshot", () => {
  it("offers an Admin a retry", () => {
    const retry = vi.fn();
    openStep.mockReturnValue({ isUnknown: true, step: undefined, retry });
    render(
      <SessionContext.Provider
        value={{
          user: { id: "user-1", name: "Reader", email: "reader@example.com", role: "admin" },
          organization: null,
          isLoading: false,
          isAuthenticated: true,
        }}
      >
        <HistoryPanel
          entries={[]}
          streak={0}
          includeArchive={false}
          isLoading={false}
          failure={null}
          truncated={false}
          summaryTitle="History Summary"
          isLead={false}
        />
      </SessionContext.Provider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(retry).toHaveBeenCalledOnce();
    expect(screen.queryByRole("link")).toBeNull();
  });
});

describe("HistoryPanel compiled-history window", () => {
  it.each([true, false])(
    "discloses the latest-period window only when truncated=%s",
    (truncated) => {
      render(
        <HistoryPanel
          entries={[]}
          streak={0}
          includeArchive
          isLoading={false}
          failure={null}
          summaryTitle="Portfolio History Summary"
          isLead={false}
          truncated={truncated}
        />,
      );
      if (truncated) {
        expect(screen.getByRole("status")).toHaveTextContent("Showing the latest 100 periods.");
      } else {
        expect(screen.queryByText("Showing the latest 100 periods.")).not.toBeInTheDocument();
      }
    },
  );
});
