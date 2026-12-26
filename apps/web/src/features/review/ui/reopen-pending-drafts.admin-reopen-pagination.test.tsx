import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TRPCClientError } from "@trpc/client";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { makeQueryClient } from "../../../shared/lib/query/query-client";
import { makeTRPCProxy } from "../../../shared/lib/trpc/trpc";
import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../test-utils/expect-defined";
import { createMockTRPC } from "../../../test-utils/mock-trpc";
import type { ReopenRequest } from "./reopen-request-card";
import { ReopenTab } from "./reopen-tab";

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

const NEXT_CURSOR = {
  id: "00000000-0000-4000-8000-000000000002",
  createdAt: "2026-04-06T12:00:00.000Z",
} as const;

function renderAdminList(
  query: (input: unknown) => unknown,
  queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  }),
) {
  const { proxy } = createMockTRPC([
    { path: ["admin", "listReopenRequests"], query },
    { path: ["admin", "pendingReopenCount"], query: { count: 2 } },
    { path: ["admin", "respondReopenRequest"], mutation: true },
  ]);
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }
  render(<ReopenTab timeZone="Europe/Moscow" />, { wrapper: Wrapper });
}

describe("Admin reopen pagination", () => {
  it("shows a retryable full-list issue when the first page fails", async () => {
    let attempts = 0;
    renderAdminList(() => {
      attempts += 1;
      if (attempts === 1) {
        const error = new TRPCClientError(
          JSON.stringify([
            {
              code: "invalid_format",
              pattern: "/^uuid$/",
              path: ["reportId"],
            },
          ]),
        );
        Object.defineProperty(error, "data", {
          value: { code: "BAD_REQUEST", httpStatus: 400 },
          configurable: true,
        });
        return Promise.reject(error);
      }
      return Promise.resolve({ items: [requests[0]], nextCursor: null });
    });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Failed to load requests: This link is invalid or the report no longer exists.",
    );
    expect(alert).not.toHaveTextContent("pattern");
    expect(clientErrorReporting.logClientError).toHaveBeenCalledWith(
      "admin.reopen_requests.list_failed",
      expect.objectContaining({
        data: { code: "BAD_REQUEST", httpStatus: 400 },
      }),
      {
        component: "ReopenTab",
        procedure: "admin.listReopenRequests",
        status: "pending",
        search: null,
      },
    );
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("Alice")).toBeInTheDocument();
  });

  it("retains the loaded row and response draft while a later page fails, then appends on Retry", async () => {
    let laterAttempts = 0;
    renderAdminList((rawInput) => {
      const input = rawInput as { cursor?: unknown };
      if (input.cursor === undefined) {
        return Promise.resolve({
          items: [requests[0]],
          nextCursor: NEXT_CURSOR,
        });
      }
      laterAttempts += 1;
      if (laterAttempts === 1) {
        return Promise.reject(new Error("older requests failed"));
      }
      return Promise.resolve({ items: [requests[1]], nextCursor: null });
    });

    const alice = expectDefined((await screen.findByText("Alice")).closest("li"));
    expect(screen.getByText("1 loaded")).toBeInTheDocument();
    await userEvent.click(within(alice).getByRole("button", { name: "Respond" }));
    await userEvent.type(within(alice).getByRole("textbox"), "Keep admin draft");
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(within(alice).getByRole("textbox")).toHaveValue("Keep admin draft");

    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry).toHaveFocus();
    const retainedDraft = within(alice).getByRole("textbox");
    await userEvent.type(retainedDraft, " corrected");
    expect(retainedDraft).toHaveFocus();
    await userEvent.click(retry);
    expect(await screen.findByText("Bob")).toBeInTheDocument();
    expect(screen.getByText("Alice")).toBeInTheDocument();
    expect(screen.getByText("2 requests")).toBeInTheDocument();
  });

  it("reports a failed next page even when the loaded list shows no rows", async () => {
    renderAdminList((rawInput) => {
      const input = rawInput as { cursor?: unknown };
      if (input.cursor === undefined) {
        return Promise.resolve({ items: [], nextCursor: NEXT_CURSOR });
      }
      return Promise.reject(new Error("older requests failed"));
    });

    await userEvent.click(await screen.findByRole("button", { name: "Load more" }));

    // The empty page must not bury the failure: the issue with its retry takes
    // the place of the load-more button instead of a silent re-enabled button.
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
  });

  it("starts a fresh server traversal for trimmed search and status changes", async () => {
    const inputs: Record<string, unknown>[] = [];
    renderAdminList((rawInput) => {
      const input = rawInput as Record<string, unknown>;
      inputs.push(input);
      const selected = input.search === "Bob" ? requests[1] : requests[0];
      return Promise.resolve({ items: [selected], nextCursor: NEXT_CURSOR });
    });

    expect(await screen.findByText("Alice")).toBeInTheDocument();
    const search = screen.getByRole("searchbox", {
      name: "Search requests…",
    });
    await userEvent.type(search, "  Bob  ");
    expect(await screen.findByText("Bob")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Approved" }));

    await waitFor(() => {
      expect(inputs).toContainEqual({
        status: "pending",
        search: "Bob",
        direction: "forward",
      });
      expect(inputs).toContainEqual({
        status: "approved",
        search: "Bob",
        direction: "forward",
      });
    });
  });

  it("starts again at page one when returning to a fresh cached filter", async () => {
    let pendingFirstPageCalls = 0;
    const approved = {
      ...requests[0],
      id: "request-approved",
      status: "approved" as const,
      requestedBy: { name: "Carol", email: "carol@example.com" },
    };
    renderAdminList((rawInput) => {
      const input = rawInput as { status: string; cursor?: unknown };
      if (input.status === "approved") {
        return Promise.resolve({ items: [approved], nextCursor: null });
      }
      if (input.cursor !== undefined) {
        return Promise.resolve({ items: [requests[1]], nextCursor: null });
      }
      pendingFirstPageCalls += 1;
      return Promise.resolve({ items: [requests[0]], nextCursor: NEXT_CURSOR });
    }, makeQueryClient());

    expect(await screen.findByText("Alice")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Bob")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Approved" }));
    expect(await screen.findByText("Carol")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Pending" }));

    await waitFor(() => {
      expect(screen.getByText("Alice")).toBeInTheDocument();
      expect(screen.queryByText("Bob")).not.toBeInTheDocument();
      expect(screen.queryByText("Carol")).not.toBeInTheDocument();
    });
    expect(pendingFirstPageCalls).toBe(2);
  });
});

function trpcResponse(data: unknown): Response {
  return new Response(JSON.stringify([{ result: { data: { json: data } } }]), {
    headers: { "content-type": "application/json" },
    status: 200,
  });
}

function requestHref(request: RequestInfo | URL): string {
  if (typeof request === "string") return request;
  if (request instanceof URL) return request.href;
  return request.url;
}

function transportInput(request: RequestInfo | URL): Record<string, unknown> {
  const href = requestHref(request);
  const encoded = new URL(href, "http://localhost").searchParams.get("input");
  const batch = JSON.parse(encoded ?? "{}") as Record<string, { json?: Record<string, unknown> }>;
  return batch["0"]?.json ?? {};
}

describe("Admin reopen pagination through the real tRPC transport", () => {
  it("sends the framework direction and compound cursor accepted by the API contract", async () => {
    const inputs: Record<string, unknown>[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((request: RequestInfo | URL) => {
        const input = transportInput(request);
        inputs.push(input);
        return Promise.resolve(
          trpcResponse(
            input.cursor === undefined
              ? { items: [requests[0]], nextCursor: NEXT_CURSOR }
              : { items: [requests[1]], nextCursor: null },
          ),
        );
      }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    });
    const proxy = makeTRPCProxy(queryClient);
    function Wrapper({ children }: { readonly children: ReactNode }) {
      return (
        <QueryClientProvider client={queryClient}>
          <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
        </QueryClientProvider>
      );
    }
    render(<ReopenTab timeZone="Europe/Moscow" />, { wrapper: Wrapper });

    expect(await screen.findByText("Alice")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByText("Bob")).toBeInTheDocument();
    expect(inputs).toEqual([
      { status: "pending", direction: "forward" },
      { status: "pending", cursor: NEXT_CURSOR, direction: "forward" },
    ]);
  });
});

it("preserves response focus when a background refetch fails", async () => {
  let failRefresh = false;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  renderAdminList(() => {
    if (failRefresh) return Promise.reject(new Error("background refresh failed"));
    return { items: [requests[0]], nextCursor: NEXT_CURSOR };
  }, queryClient);
  const alice = expectDefined((await screen.findByText("Alice")).closest("li"));
  await userEvent.click(within(alice).getByRole("button", { name: "Respond" }));
  const response = within(alice).getByRole("textbox");
  await userEvent.type(response, "Unsaved response");
  expect(response).toHaveFocus();
  failRefresh = true;
  await act(async () => {
    await queryClient.refetchQueries({ type: "active" });
  });
  expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Try again.");
  expect(screen.getByRole("button", { name: "Retry" })).toBeEnabled();
  expect(response).toHaveFocus();
  expect(response).toHaveValue("Unsaved response");
});
