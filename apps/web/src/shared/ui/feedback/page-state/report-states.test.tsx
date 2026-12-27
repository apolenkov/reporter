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

function renderFor(role: Role, state: React.JSX.Element, historyOrFailure?: History | Error) {
  const history = historyOrFailure instanceof Error ? undefined : historyOrFailure;
  const failure = historyOrFailure instanceof Error ? historyOrFailure : undefined;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  if (history !== undefined) client.setQueryData(["history"], history);
  loadHistory
    .mockReset()
    .mockImplementation(() => (failure ? Promise.reject(failure) : new Promise(() => undefined)));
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
        "The report appears once an administrator opens the week. Contact your administrator if you are waiting for the week to open.",
      ),
    ).toBeVisible();
    expect(screen.queryByRole("link", { name: "Report history" })).toBeNull();
  });

  it("keeps viewer History without requesting a new report history", () => {
    renderFor("viewer", <NoPeriodState />);
    expect(screen.getByRole("heading", { level: 1, name: "No open week" })).toBeVisible();
    expect(screen.getByText(/once an Admin opens the week/)).toBeVisible();
    expect(screen.getByRole("link", { name: "Report history" })).toHaveAttribute(
      "href",
      "/reports",
    );
    expect(loadHistory).not.toHaveBeenCalled();
  });
});

describe("NoPeriodState", () => {
  it.each(["periods", undefined] as const)("lets an Admin add a period (%s)", (step) => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: false, step });
    renderFor("admin", <NoPeriodState />);

    expect(screen.getByText("Add a period to start collecting reports.")).toBeVisible();
    expect(linkTargets()[0]).toEqual(["Add period", "/admin?tab=periods"]);
  });

  it("sends an Admin to the first open step before the period", () => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: false, step: "groups" });
    renderFor("admin", <NoPeriodState />);

    expect(linkTargets()[0]).toEqual(["Create a group", "/admin?tab=groups"]);
    expect(screen.queryByRole("link", { name: "Add period" })).toBeNull();
  });

  it("offers no step and no advice while the Admin data is unknown", () => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: true, step: undefined });
    renderFor("admin", <NoPeriodState />);

    expect(screen.getByRole("heading", { level: 1, name: "No open week" })).toBeInTheDocument();
    expect(screen.queryByText("Add a period to start collecting reports.")).toBeNull();
    expect(screen.queryByText("Finish the first launch first.")).toBeNull();
    expect(linkTargets()).toEqual([["Report history", "/reports"]]);
  });
});

const PRESENT_HISTORY = [
  ["a report", { entries: [{ id: "report-a" }], archiveCount: 0 }],
  ["archived reports only", { entries: [], archiveCount: 2 }],
] as const;

describe("Head history without an open week", () => {
  it.each(PRESENT_HISTORY)("keeps History with %s", (_case, history) => {
    renderFor("head", <NoPeriodState />, history);
    expect(screen.getByRole("link", { name: "Report history" })).toHaveAttribute(
      "href",
      "/reports",
    );
  });

  it("hides confirmed empty History", () => {
    renderFor("head", <NoPeriodState />, EMPTY);
    expect(screen.queryByRole("link", { name: "Report history" })).toBeNull();
  });

  it("hides History while the first lookup is still pending", () => {
    renderFor("head", <NoPeriodState />);
    expect(screen.queryByRole("link", { name: "Report history" })).toBeNull();
    expect(loadHistory).toHaveBeenCalledOnce();
  });

  it("preserves History after the initial history request fails", async () => {
    renderFor("head", <NoPeriodState />, new Error("offline"));
    expect(await screen.findByRole("link", { name: "Report history" })).toHaveAttribute(
      "href",
      "/reports",
    );
  });

  it("keeps confirmed empty History hidden after a failed refresh", async () => {
    const client = renderFor("head", <NoPeriodState />, EMPTY);
    loadHistory.mockRejectedValue(new Error("offline"));
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["history"] });
    });
    expect(screen.queryByRole("link", { name: "Report history" })).toBeNull();
    expect(loadHistory).toHaveBeenCalledOnce();
  });
});

describe("Admin history without an open week", () => {
  it.each(PRESENT_HISTORY)("keeps History and Add period with %s", (_case, history) => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: false, step: "periods" });
    renderFor("admin", <NoPeriodState />, history);
    expect(screen.getByRole("link", { name: "Report history" })).toHaveAttribute(
      "href",
      "/reports",
    );
    expect(screen.getByRole("link", { name: "Add period" })).toBeVisible();
  });

  it("hides confirmed empty History but keeps Add period", () => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: false, step: "periods" });
    renderFor("admin", <NoPeriodState />, EMPTY);
    expect(screen.queryByRole("link", { name: "Report history" })).toBeNull();
    expect(screen.getByRole("link", { name: "Add period" })).toBeVisible();
  });

  it("keeps History while the first lookup is pending", () => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: false, step: "periods" });
    renderFor("admin", <NoPeriodState />);
    expect(screen.getByRole("link", { name: "Report history" })).toBeVisible();
    expect(loadHistory).toHaveBeenCalledOnce();
  });

  it("keeps History after a failed refresh", async () => {
    vi.mocked(useOpenSetupStep).mockReturnValue({ isUnknown: true, step: undefined });
    const client = renderFor("admin", <NoPeriodState />, EMPTY);
    loadHistory.mockRejectedValue(new Error("offline"));
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["history"] });
    });
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Report history" })).toBeVisible();
    });
    expect(loadHistory).toHaveBeenCalledOnce();
  });
});

it.each(["lead", "viewer"] as const)("keeps History without a new lookup for a %s", (role) => {
  renderFor(role, <NoPeriodState />);
  expect(linkTargets()).toEqual([["Report history", "/reports"]]);
  expect(loadHistory).not.toHaveBeenCalled();
});

it("supports a primary action without announcing an alert; history stays secondary", async () => {
  const onAction = vi.fn();
  render(
    <PageState
      title="Empty"
      action={{ label: "Copy", onAction }}
      links={[{ href: "/reports", label: "History" }]}
    />,
  );
  expect(screen.queryByRole("alert")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Copy" }));
  expect(onAction).toHaveBeenCalledOnce();
  expect(screen.getByRole("link", { name: "History" })).toHaveAttribute("data-variant", "outline");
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
