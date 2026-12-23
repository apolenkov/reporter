// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { HistoryEntry } from "../../../report-sections";

vi.mock("../fill-from-button/lead-history-list", () => ({
  LeadHistoryList: () => <div data-testid="history-list" />,
}));
vi.mock("../fill-from-button/lead-history-sidebar", () => ({
  LeadHistorySidebar: () => <aside data-testid="history-summary" />,
}));
vi.mock("../lead-history-skeleton/lead-history-skeleton", () => ({
  LeadHistorySkeleton: () => <div data-testid="history-skeleton" />,
}));

import { HistoryPanel } from "../periods-tab/report-history-panel";

describe("HistoryPanel desktop empty composition", () => {
  it("stretches the empty state through the summary rail row", () => {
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

    expect(screen.getByTestId("history-panel-grid")).toHaveClass("items-stretch");
    expect(screen.getByTestId("history-panel-list")).toHaveClass("flex", "flex-col");
    const emptyState = screen.getByTestId("history-empty-state");

    expect(emptyState).toHaveAttribute("data-slot", "empty-state");
    expect(emptyState).toHaveClass("flex-1", "items-center", "justify-center", "bg-surface-empty");
    expect(emptyState).not.toHaveClass("bg-card");
    expect(screen.getByTestId("history-summary")).toBeInTheDocument();
    expect(
      screen.getByText("No reports yet. Published reports will appear here."),
    ).toBeInTheDocument();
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
