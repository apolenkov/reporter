import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Role } from "@weeklyreport/shared";
import { describe, expect, it, vi } from "vitest";

import { useOpenSetupStep } from "../../../hooks/query/use-open-setup-step";
import { SessionContext } from "../../../lib/auth/session-provider";
import { PageState } from "./page-state";
import { NoPeriodState, ReportNotFoundState } from "./report-states";

vi.mock("../../../hooks/query/use-open-setup-step", () => ({ useOpenSetupStep: vi.fn() }));

interface History {
  readonly entries: readonly { readonly id: string }[];
  readonly archiveCount: number;
}
const EMPTY: History = { entries: [], archiveCount: 0 };

const loadHistory = vi.hoisted(() => vi.fn<() => Promise<unknown>>());
vi.mock("../../../lib/trpc/trpc-context", () => ({
  useTRPC: () => ({
    reports: {
      compiledHistory: { queryOptions: () => ({ queryKey: ["history"], queryFn: loadHistory }) },
    },
  }),
}));

function renderFor(role: Role, state: React.JSX.Element, history?: History) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  if (history !== undefined) client.setQueryData(["history"], history);
  loadHistory.mockReset().mockImplementation(() => new Promise(() => undefined));
  render(
    <SessionContext.Provider
      value={{
        user: { id: "user-1", name: "Reader", email: "reader@example.com", role },
        organization: null,
        isLoading: false,
        isAuthenticated: true,
      }}
    >
      <QueryClientProvider client={client}>{state}</QueryClientProvider>
    </SessionContext.Provider>,
  );
  return client;
}

function linkTargets() {
  return screen.queryAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")]);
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

describe("first launch without an open week", () => {
  it("tells the Head what appears and whom to contact without an empty History action", () => {
    renderFor("head", <NoPeriodState />, EMPTY);
    expect(screen.getByRole("heading", { level: 1, name: "No open week" })).toBeVisible();
    expect(
      screen.getByText(
        "The report appears once an administrator opens the week and Reporters start filling it in. Contact your administrator if you are waiting for the week to open.",
      ),
    ).toBeVisible();
    expect(screen.queryByRole("link", { name: "Report history" })).toBeNull();
  });

  it("tells a reader when the published report appears without requesting report history", () => {
    renderFor("viewer", <NoPeriodState />);
    expect(screen.getByRole("heading", { level: 1, name: "No open week" })).toBeVisible();
    expect(
      screen.getByText(
        "A published report appears here once an administrator opens the week and the Head publishes it. Contact the Head if you are waiting for the report.",
      ),
    ).toBeVisible();
    expect(screen.queryByRole("link", { name: "Report history" })).toBeNull();
    expect(loadHistory).not.toHaveBeenCalled();
  });
});

describe("NoPeriodState", () => {
  it.each(["periods", undefined] as const)("lets an Admin open the period (%s)", (step) => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: false, step });
    renderFor("admin", <NoPeriodState />);

    expect(linkTargets()[0]).toEqual(["Open a week", "/admin?tab=periods"]);
  });

  it("sends an Admin to the first open step before the period", () => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: false, step: "groups" });
    renderFor("admin", <NoPeriodState />);

    expect(linkTargets()[0]).toEqual(["Create a group", "/admin?tab=groups"]);
    expect(screen.queryByRole("link", { name: "Open a week" })).toBeNull();
  });

  it("offers no step and no advice while the Admin data is unknown", () => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: true, step: undefined });
    renderFor("admin", <NoPeriodState />);

    expect(screen.getByRole("heading", { level: 1, name: "No open week" })).toBeInTheDocument();
    expect(screen.queryByText("Open a week to start collecting reports.")).toBeNull();
    expect(screen.queryByText("Finish the first launch first.")).toBeNull();
    expect(linkTargets()).toEqual([["Report history", "/reports"]]);
  });

  it.each(["lead", "head", "viewer"] as const)("tells a %s who opens the week", (role) => {
    renderFor(role, <NoPeriodState />);

    expect(screen.getByText(/opens the week/)).toBeInTheDocument();
    expect(linkTargets()).toEqual(role === "lead" ? [["Report history", "/reports"]] : []);
  });
});

describe.each(["head", "admin"] as const)("history for %s without an open period", (role) => {
  it.each([
    ["no reports", EMPTY, false],
    ["a report", { entries: [{ id: "report-a" }], archiveCount: 0 }, true],
    ["archived reports only", { entries: [], archiveCount: 2 }, true],
    ["an unfinished lookup", undefined, true],
  ] as const)("checks the history link with %s", (_case, history, shown) => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: false, step: "periods" });
    renderFor(role, <NoPeriodState />, history);
    const link = screen.queryByRole("link", { name: "Report history" });
    if (shown && (history !== undefined || role === "admin"))
      expect(link).toHaveAttribute("href", "/reports");
    else expect(link).toBeNull();
    if (role === "admin") expect(screen.getByRole("link", { name: "Open a week" })).toBeVisible();
    if (history === undefined) expect(loadHistory).toHaveBeenCalledOnce();
  });
  it("does not offer an empty or unknown Head history after lookup failure", async () => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: true, step: undefined });
    const client = renderFor(role, <NoPeriodState />, EMPTY);
    loadHistory.mockRejectedValue(new Error("offline"));
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["history"] });
    });
    await waitFor(() => {
      const link = screen.queryByRole("link", { name: "Report history" });
      if (role === "admin") expect(link).toBeVisible();
      else expect(link).toBeNull();
    });
    expect(loadHistory).toHaveBeenCalledOnce();
  });
});

it.each(["lead", "viewer"] as const)("does not look up report history for a %s", (role) => {
  renderFor(role, <NoPeriodState />);
  expect(linkTargets()).toEqual(role === "lead" ? [["Report history", "/reports"]] : []);
  expect(loadHistory).not.toHaveBeenCalled();
});

describe("PageState with a retry", () => {
  it("keeps a changing retry label visible and reserves both widths", () => {
    render(
      <PageState
        title="Unavailable"
        retry={{ label: "Retry", pendingLabel: "Retrying", retrying: true, onRetry: vi.fn() }}
      />,
    );
    const button = screen.getByRole("button", { name: "Retrying", busy: true });
    expect(button.querySelector("[data-button-content]")).toHaveTextContent("Retrying");
    expect(button.querySelectorAll("[data-reserve-label]")).toHaveLength(2);
  });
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
