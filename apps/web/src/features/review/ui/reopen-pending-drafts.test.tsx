import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../test-utils/expect-defined";
import { createMockTRPC } from "../../../test-utils/mock-trpc";
import { ReopenRequestsCard } from "../../dashboard/ui/reopen-requests-card/reopen-requests-card";
import type { ReopenRequest } from "./reopen-request-card";
import { ReopenTab } from "./reopen-tab";
import { ReopenTabLabel } from "./reopen-tab-label";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    back: () => undefined,
    forward: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
    push: () => undefined,
    prefetch: () => undefined,
  }),
  useSearchParams: () => new URLSearchParams(),
}));

const clientErrorReporting = vi.hoisted(() => ({
  logClientError: vi.fn(),
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock("../../../shared/lib/errors/client-error-reporting", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../shared/lib/errors/client-error-reporting")>()),
  logClientError: clientErrorReporting.logClientError,
}));

afterEach(() => {
  vi.unstubAllGlobals();
  clientErrorReporting.logClientError.mockClear();
});

const requests: readonly ReopenRequest[] = ["Alice", "Bob"].map((name, index) => ({
  id: `request-${index}`,
  status: "pending",
  reason: `${name} reason`,
  reviewNote: null,
  reviewedAt: null,
  reviewedBy: null,
  createdAt: "2026-04-06T12:00:00.000Z",
  requestedBy: { name, email: `${name.toLowerCase()}@example.com` },
  report: {
    periodStart: "2026-04-06T00:00:00.000Z",
    periodEnd: "2026-04-10T00:00:00.000Z",
    weekLabel: null,
  },
}));

function mountQueue(Component: typeof ReopenTab | typeof ReopenRequestsCard) {
  const reportInput = { reportId: "a0000000-0000-4000-8000-000000000001" };
  const pending = Promise.withResolvers<{
    staleAutoClosed: boolean;
    decision: "approved";
  }>();
  let reviewCalls = 0;
  let weeklyReportCalls = 0;
  let leadFormCalls = 0;
  let activeReportCalls = 0;
  const { proxy, captured } = createMockTRPC([
    {
      path: ["admin", "listReopenRequests"],
      query: { items: requests, nextCursor: null },
    },
    { path: ["admin", "pendingReopenCount"], query: { count: 2 } },
    { path: ["admin", "respondReopenRequest"], mutation: true },
    {
      path: ["review", "dashboard"],
      query: () => ({
        sectionStatus: ++reviewCalls === 1 ? "submitted" : "draft",
      }),
    },
    { path: ["archive", "list"], query: {} },
    {
      path: ["weeklyReport", "get"],
      query: () => ({ submissionCount: ++weeklyReportCalls === 1 ? 4 : 3 }),
    },
    { path: ["activity", "live"], query: {} },
    {
      path: ["leadForm", "byPeriod"],
      query: () => ({ editable: ++leadFormCalls > 1 }),
    },
    {
      path: ["reports", "getActive"],
      query: () => ({ editable: ++activeReportCalls > 1 }),
    },
  ]);
  const mutation = expectDefined(captured["admin.respondReopenRequest"]);
  mutation.mutationFn.mockReturnValue(pending.promise);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }
  function LiveReportObservers() {
    useQuery(proxy.review.dashboard.queryOptions());
    useQuery(proxy.weeklyReport.get.queryOptions({}));
    useQuery(proxy.leadForm.byPeriod.queryOptions(reportInput));
    useQuery(proxy.reports.getActive.queryOptions());
    return null;
  }
  render(
    <>
      <Component timeZone="Europe/Moscow" />
      <LiveReportObservers />
    </>,
    { wrapper: Wrapper },
  );
  return {
    pending,
    mutation,
    dependentReadState: () => ({
      sectionStatus: queryClient.getQueryData<{ sectionStatus: string }>(
        proxy.review.dashboard.queryKey(),
      )?.sectionStatus,
      submissionCount: queryClient.getQueryData<{ submissionCount: number }>(
        proxy.weeklyReport.get.queryKey(),
      )?.submissionCount,
      leadEditable: queryClient.getQueryData<{ editable: boolean }>(
        proxy.leadForm.byPeriod.queryKey(reportInput),
      )?.editable,
      activeEditable: queryClient.getQueryData<{ editable: boolean }>(
        proxy.reports.getActive.queryKey(),
      )?.editable,
    }),
  };
}

describe.each([
  { name: "Dashboard", Component: ReopenRequestsCard },
  { name: "Admin", Component: ReopenTab },
])("$name response draft", ({ Component }) => {
  it.each(["success", "failure"] as const)(
    "keeps draft ownership and refreshes dependent reads after response %s",
    async (outcome) => {
      const { pending, mutation, dependentReadState } = mountQueue(Component);
      const user = userEvent.setup();
      await screen.findByText("Alice");
      await waitFor(() => {
        expect(dependentReadState()).toEqual({
          sectionStatus: "submitted",
          submissionCount: 4,
          leadEditable: false,
          activeEditable: false,
        });
      });
      const alice = expectDefined(screen.getByText("Alice").closest("li"));
      const bob = expectDefined(screen.getByText("Bob").closest("li"));
      await user.click(within(alice).getByRole("button", { name: "Respond" }));
      const note = within(alice).getByRole("textbox");
      await user.type(note, "Alice submitted note");
      await user.click(within(alice).getByRole("button", { name: "Approve" }));
      await waitFor(() => {
        expect(mutation.calls).toHaveLength(1);
      });

      const bobRespond = within(bob).getByRole("button", { name: "Respond" });
      expect(bobRespond).toBeDisabled();
      expect(note).toBeDisabled();
      await user.click(bobRespond);
      await user.type(note, " unsent replacement");
      expect(within(bob).queryByRole("textbox")).not.toBeInTheDocument();
      expect(note).toHaveValue("Alice submitted note");

      await act(async () => {
        if (outcome === "success")
          pending.resolve({ staleAutoClosed: false, decision: "approved" });
        else pending.reject(new Error("Response failed"));
        await pending.promise.catch(() => undefined);
      });
      await waitFor(() => {
        expect(dependentReadState()).toEqual({
          sectionStatus: "draft",
          submissionCount: 3,
          leadEditable: true,
          activeEditable: true,
        });
      });
      await waitFor(() => {
        expect(bobRespond).toBeEnabled();
      });
      if (outcome === "success") {
        expect(within(alice).queryByRole("textbox")).not.toBeInTheDocument();
      } else {
        expect(note).toBeEnabled();
        expect(note).toHaveValue("Alice submitted note");
        await user.type(note, " corrected");
        expect(note).toHaveValue("Alice submitted note corrected");
      }
      await user.click(bobRespond);
      const nextNote = within(bob).getByRole("textbox");
      expect(nextNote).toHaveValue("");
      await user.type(nextNote, "Bob new note");
      expect(nextNote).toHaveValue("Bob new note");
      expect(mutation.calls).toEqual([
        { id: "request-0", decision: "approved", note: "Alice submitted note" },
      ]);
    },
  );

  it("keeps an unsent note per request across switches and cancel", async () => {
    mountQueue(Component);
    const user = userEvent.setup();
    const alice = expectDefined((await screen.findByText("Alice")).closest("li"));
    const bob = expectDefined(screen.getByText("Bob").closest("li"));
    await user.click(within(alice).getByRole("button", { name: "Respond" }));
    await user.type(within(alice).getByRole("textbox"), "Alice draft");
    await user.click(within(alice).getByRole("button", { name: "Cancel" }));
    expect(within(alice).queryByRole("textbox")).not.toBeInTheDocument();

    await user.click(within(alice).getByRole("button", { name: "Respond" }));
    expect(within(alice).getByRole("textbox")).toHaveValue("Alice draft");
    await user.click(within(bob).getByRole("button", { name: "Respond" }));
    const bobNote = within(bob).getByRole("textbox");
    expect(bobNote).toHaveValue("");
    await user.type(bobNote, "Bob draft");
    await user.click(within(alice).getByRole("button", { name: "Respond" }));
    expect(within(alice).getByRole("textbox")).toHaveValue("Alice draft");
  });

  it("clears only the answered request note after success", async () => {
    const { pending } = mountQueue(Component);
    const user = userEvent.setup();
    const alice = expectDefined((await screen.findByText("Alice")).closest("li"));
    const bob = expectDefined(screen.getByText("Bob").closest("li"));
    await user.click(within(alice).getByRole("button", { name: "Respond" }));
    await user.type(within(alice).getByRole("textbox"), "Alice draft");
    await user.click(within(alice).getByRole("button", { name: "Cancel" }));
    await user.click(within(bob).getByRole("button", { name: "Respond" }));
    await user.type(within(bob).getByRole("textbox"), "Bob draft");
    await user.click(within(alice).getByRole("button", { name: "Respond" }));
    await user.click(within(alice).getByRole("button", { name: "Approve" }));
    await act(async () => {
      pending.resolve({ staleAutoClosed: false, decision: "approved" });
      await pending.promise;
    });
    await waitFor(() => {
      expect(within(alice).queryByRole("textbox")).not.toBeInTheDocument();
    });
    await user.click(within(bob).getByRole("button", { name: "Respond" }));
    expect(within(bob).getByRole("textbox")).toHaveValue("Bob draft");
    await user.click(within(bob).getByRole("button", { name: "Cancel" }));
    await user.click(within(alice).getByRole("button", { name: "Respond" }));
    expect(within(alice).getByRole("textbox")).toHaveValue("");
  });
});

describe("Admin reopen response cache recovery", () => {
  it("preserves the rejected draft while refreshing a race-terminal row and pending count", async () => {
    const response = Promise.withResolvers<never>();
    const listRefresh = Promise.withResolvers<{
      items: readonly ReopenRequest[];
      nextCursor: null;
    }>();
    let listCalls = 0;
    let countCalls = 0;
    const { proxy, captured } = createMockTRPC([
      {
        path: ["admin", "listReopenRequests"],
        query: () => {
          listCalls += 1;
          if (listCalls === 1) {
            return Promise.resolve({ items: [requests[0]], nextCursor: null });
          }
          return listRefresh.promise;
        },
      },
      {
        path: ["admin", "pendingReopenCount"],
        query: () => {
          countCalls += 1;
          return Promise.resolve({ count: countCalls === 1 ? 1 : 0 });
        },
      },
      { path: ["admin", "respondReopenRequest"], mutation: true },
      { path: ["review", "dashboard"], query: {} },
      { path: ["archive", "list"], query: {} },
      { path: ["weeklyReport", "get"], query: {} },
      { path: ["activity", "live"], query: {} },
      { path: ["reports", "getActive"], query: {} },
      { path: ["leadForm", "byPeriod"], query: {} },
    ]);
    const mutation = expectDefined(captured["admin.respondReopenRequest"]);
    mutation.mutationFn.mockReturnValue(response.promise);
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
        mutations: { retry: false },
      },
    });
    function Wrapper({ children }: { readonly children: ReactNode }) {
      return (
        <QueryClientProvider client={queryClient}>
          <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
        </QueryClientProvider>
      );
    }
    render(
      <>
        <ReopenTabLabel />
        <ReopenTab timeZone="Europe/Moscow" />
      </>,
      { wrapper: Wrapper },
    );

    const alice = expectDefined((await screen.findByText("Alice")).closest("li"));
    expect(await screen.findByTestId("reopen-tab-count")).toHaveTextContent("1");
    await userEvent.click(within(alice).getByRole("button", { name: "Respond" }));
    const note = within(alice).getByRole("textbox");
    await userEvent.type(note, "Keep the race note");
    await userEvent.click(within(alice).getByRole("button", { name: "Approve" }));
    await waitFor(() => {
      expect(mutation.calls).toHaveLength(1);
    });

    const conflict = Object.assign(new Error("Request already processed"), {
      data: { code: "CONFLICT", httpStatus: 409 },
    });
    await act(async () => {
      response.reject(conflict);
      await response.promise.catch(() => undefined);
    });

    await waitFor(() => {
      expect(listCalls).toBe(2);
      expect(countCalls).toBe(2);
      expect(queryClient.getQueryData(proxy.admin.pendingReopenCount.queryKey())).toEqual({
        count: 0,
      });
    });
    expect(note).toBeEnabled();
    expect(note).toHaveValue("Keep the race note");

    listRefresh.resolve({ items: [], nextCursor: null });
    await waitFor(() => {
      expect(screen.queryByText("Alice")).not.toBeInTheDocument();
    });
  });
});
