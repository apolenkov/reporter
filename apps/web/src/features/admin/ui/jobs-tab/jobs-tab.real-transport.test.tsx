import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FailedJob } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeTRPCProxy } from "../../../../shared/lib/trpc/trpc";
import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() },
}));

import { JobsTab } from "./jobs-tab";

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

const JOB: FailedJob = {
  id: "job-refresh-proof",
  name: "send-reminder-email",
  failedReason: "SMTP timeout",
  stacktrace: ["at smtpClient.send (smtp.ts:42)"],
  attemptsMade: 3,
  timestamp: Date.UTC(2026, 4, 1, 9, 0, 0),
};

function trpcResponse(data: unknown): Response {
  return new Response(JSON.stringify([{ result: { data: { json: data } } }]), {
    headers: { "content-type": "application/json" },
    status: 200,
  });
}

const DLQ_COUNT = {
  count: 1,
  byQueue: [{ queue: "email-reminder", count: 1 }],
};

function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function requestPath(input: RequestInfo | URL): string {
  return decodeURIComponent(new URL(requestUrl(input), "http://localhost").pathname).replace(
    "/trpc/",
    "",
  );
}

// httpBatchLink merges same-tick queries into one request; answer each
// procedure on its own and return them as one batched response.
function batchAware(handler: (path: string) => Promise<Response> | Response) {
  return async (input: RequestInfo | URL): Promise<Response> => {
    const paths = requestPath(input).split(",");
    const responses = await Promise.all(paths.map((path) => Promise.resolve(handler(path))));
    const [only] = responses;
    if (only && responses.length === 1) return only;
    const bodies = await Promise.all(
      responses.map(async (response) => {
        const [body] = (await response.json()) as unknown[];
        return body;
      }),
    );
    return new Response(JSON.stringify(bodies), {
      headers: { "content-type": "application/json" },
      status: 200,
    });
  };
}

function actionResponse(path: string, action: "retry" | "remove"): Response {
  if (path === "admin.jobs.retryFailed" && action === "retry") {
    return trpcResponse({ retried: true, jobId: JOB.id });
  }
  if (path === "admin.jobs.removeFailed" && action === "remove") {
    return trpcResponse({ removed: true, jobId: JOB.id });
  }
  throw new Error(`Unexpected tRPC request: ${path}`);
}

async function listResponse(
  requestPaths: readonly string[],
  listRefresh?: Promise<void>,
): Promise<Response> {
  const listRequestCount = requestPaths.filter((item) => item === "admin.jobs.listFailed").length;
  if (listRequestCount > 1) await listRefresh;
  return trpcResponse({ jobs: listRequestCount === 1 ? [JOB] : [], nextCursor: null });
}

function renderWithRealTransport(action: "retry" | "remove", listRefresh?: Promise<void>) {
  const requestPaths: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(
      batchAware((path) => {
        requestPaths.push(path);
        if (path === "admin.dlqCount") return trpcResponse(DLQ_COUNT);
        if (path === "admin.jobs.listFailed") return listResponse(requestPaths, listRefresh);
        return actionResponse(path, action);
      }),
    ),
  );

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
  const proxy = makeTRPCProxy(queryClient);
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }
  render(<JobsTab timeZone="Europe/Moscow" />, { wrapper: Wrapper });
  return { invalidateSpy, proxy, requestPaths };
}

async function openRemovalWithKeyboard() {
  const row = await screen.findByTestId(`jobs-row-${JOB.id}`);
  const user = userEvent.setup();
  const picker = screen.getByLabelText("Queue");
  const search = screen.getByLabelText("Search failed jobs");
  await user.tab();
  expect(screen.getByRole("link", { name: "Open PDF exports" })).toHaveFocus();
  await user.tab();
  expect(picker).toHaveFocus();
  await user.tab();
  expect(search).toHaveFocus();
  await user.keyboard("job-refresh");
  expect(search).toHaveValue("job-refresh");
  await user.tab();
  await user.tab();
  await user.tab();
  const trigger = within(row).getByRole("button", { name: /^Delete failed job from/ });
  expect(trigger).toHaveFocus();
  await user.keyboard("{Enter}");
  const dialog = await screen.findByRole("alertdialog", { name: "Delete failed job?" });
  expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus();
  return { row, user, picker, trigger, dialog };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

describe("JobsTab failed-list refresh through the real tRPC transport", () => {
  it("returns keyboard focus to the queue picker after removing the last matching failed job", async () => {
    const { requestPaths } = renderWithRealTransport("remove");
    const { row, user, picker, dialog } = await openRemovalWithKeyboard();
    await user.tab();
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(row).not.toBeInTheDocument();
      expect(dialog).not.toBeInTheDocument();
    });
    await waitFor(
      () => {
        expect(picker).toHaveFocus();
      },
      { timeout: 1000 },
    );
    expect(requestPaths.filter((path) => path === "admin.jobs.removeFailed")).toHaveLength(1);
  });

  it("keeps focus on the queue picker when the removed row disappears after closing the dialog", async () => {
    const refresh = Promise.withResolvers<undefined>();
    renderWithRealTransport("remove", refresh.promise);
    const { row, user, picker, dialog } = await openRemovalWithKeyboard();
    await user.tab();
    await user.keyboard("{Enter}");
    try {
      await waitFor(
        () => {
          expect(dialog).not.toBeInTheDocument();
          expect(picker).toHaveFocus();
        },
        { timeout: 1000 },
      );
      expect(row).toBeInTheDocument();
    } finally {
      refresh.resolve(undefined);
    }
    await waitFor(() => {
      expect(row).not.toBeInTheDocument();
    });
    expect(picker).toHaveFocus();
  });

  it("returns focus to the original Delete button when removal is cancelled with Escape", async () => {
    const { requestPaths } = renderWithRealTransport("remove");
    const { row, user, trigger, dialog } = await openRemovalWithKeyboard();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(dialog).not.toBeInTheDocument();
      expect(trigger).toHaveFocus();
    });
    expect(row).toBeInTheDocument();
    expect(requestPaths).not.toContain("admin.jobs.removeFailed");
  });

  it.each(["retry", "remove"] as const)(
    "%s success refetches the infinite list and removes the stale row",
    async (action) => {
      const { invalidateSpy, proxy, requestPaths } = renderWithRealTransport(action);

      const row = await screen.findByTestId(`jobs-row-${JOB.id}`);
      expect(row).toBeInTheDocument();
      if (action === "retry") {
        await userEvent.click(within(row).getByRole("button", { name: /^Retry job from/ }));
      } else {
        await userEvent.click(within(row).getByRole("button", { name: /^Delete failed job from/ }));
        const dialog = await screen.findByRole("alertdialog", {
          name: "Delete failed job?",
        });
        await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
      }

      await waitFor(() => {
        expect(screen.queryByTestId(`jobs-row-${JOB.id}`)).toBeNull();
      });
      expect(requestPaths.filter((path) => path === "admin.jobs.listFailed")).toHaveLength(2);
      expect(invalidateSpy).toHaveBeenCalledWith(
        proxy.admin.jobs.listFailed.infiniteQueryFilter({
          queue: "email-reminder",
        }),
      );
      expect(invalidateSpy).toHaveBeenCalledWith(proxy.admin.dlqCount.pathFilter());
    },
  );

  it("refreshes the retried job's queue when selection changes while retry is pending", async () => {
    const retryResponse = Promise.withResolvers<Response>();
    const requestPaths: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(
        batchAware((path) => {
          requestPaths.push(path);
          if (path === "admin.dlqCount") {
            return Promise.resolve(trpcResponse(DLQ_COUNT));
          }
          if (path === "admin.jobs.listFailed") {
            return Promise.resolve(trpcResponse({ jobs: [JOB], nextCursor: null }));
          }
          if (path === "admin.jobs.retryFailed") return retryResponse.promise;
          throw new Error(`Unexpected tRPC request: ${path}`);
        }),
      ),
    );

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const proxy = makeTRPCProxy(queryClient);
    function Wrapper({ children }: { readonly children: ReactNode }) {
      return (
        <QueryClientProvider client={queryClient}>
          <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
        </QueryClientProvider>
      );
    }
    render(<JobsTab timeZone="Europe/Moscow" />, { wrapper: Wrapper });

    const row = await screen.findByTestId(`jobs-row-${JOB.id}`);
    expect(row).toBeInTheDocument();
    await userEvent.click(within(row).getByRole("button", { name: /^Retry job from/ }));
    await waitFor(() => {
      expect(requestPaths).toContain("admin.jobs.retryFailed");
    });
    await userEvent.selectOptions(screen.getByLabelText("Queue"), "pdf-export");

    retryResponse.resolve(trpcResponse({ retried: true, jobId: JOB.id }));
    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith(
        proxy.admin.jobs.listFailed.infiniteQueryFilter({
          queue: "email-reminder",
        }),
      );
    });
    expect(invalidateSpy).not.toHaveBeenCalledWith(
      proxy.admin.jobs.listFailed.infiniteQueryFilter({ queue: "pdf-export" }),
    );
  });
});
