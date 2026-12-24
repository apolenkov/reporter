import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Role } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { useOpenSetupStep } from "../../../hooks/query/use-open-setup-step";
import { SessionContext } from "../../../lib/auth/session-provider";
import { PageState } from "./page-state";
import { NoPeriodState, ReportNotFoundState } from "./report-states";

vi.mock("../../../hooks/query/use-open-setup-step", () => ({ useOpenSetupStep: vi.fn() }));

function renderFor(role: Role, state: React.JSX.Element) {
  render(
    <SessionContext.Provider
      value={{
        user: { id: "user-1", name: "Reader", email: "reader@example.com", role },
        organization: null,
        isLoading: false,
        isAuthenticated: true,
      }}
    >
      {state}
    </SessionContext.Provider>,
  );
}

function linkTargets() {
  return screen.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")]);
}

describe("ReportNotFoundState", () => {
  it.each([
    ["lead", "/reporter/report"],
    ["head", "/head/report"],
    ["admin", "/head/report"],
    ["viewer", "/reports/latest"],
  ] as const)("sends a %s to their current report or the history", (role, current) => {
    renderFor(role, <ReportNotFoundState />);

    expect(screen.getByRole("heading", { level: 1, name: "Report not found" })).toBeInTheDocument();
    expect(linkTargets()).toEqual([
      ["Current report", current],
      ["Report history", "/reports"],
    ]);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("NoPeriodState", () => {
  it.each(["periods", undefined] as const)("lets an Admin open the period (%s)", (step) => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: false, step });
    renderFor("admin", <NoPeriodState />);

    expect(linkTargets()[0]).toEqual(["Open a period", "/admin?tab=periods"]);
  });

  it("sends an Admin to the first open step before the period", () => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: false, step: "groups" });
    renderFor("admin", <NoPeriodState />);

    expect(linkTargets()[0]).toEqual(["Create a group", "/admin?tab=groups"]);
    expect(screen.queryByRole("link", { name: "Open a period" })).toBeNull();
  });

  it("offers no step and no advice while the Admin data is unknown", () => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: true, step: undefined });
    renderFor("admin", <NoPeriodState />);

    expect(screen.getByRole("heading", { level: 1, name: "No open period" })).toBeInTheDocument();
    expect(screen.queryByText("Open a week to start collecting reports.")).toBeNull();
    expect(screen.queryByText("Finish the first launch first.")).toBeNull();
    expect(linkTargets()).toEqual([["Report history", "/reports"]]);
  });

  it.each(["lead", "head", "viewer"] as const)("tells a %s who opens the week", (role) => {
    renderFor(role, <NoPeriodState />);

    expect(screen.getByText(/once an Admin opens the week/)).toBeInTheDocument();
    expect(linkTargets()).toEqual([["Report history", "/reports"]]);
  });
});

describe("PageState with a retry", () => {
  it("is announced under its title and repeats the load", async () => {
    const onRetry = vi.fn();
    render(
      <PageState title="Not loaded" description="Try again." retry={{ label: "Retry", onRetry }} />,
    );

    expect(screen.getByRole("alert", { name: "Not loaded" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
