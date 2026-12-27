import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

import {
  BASE_DESCRIPTORS,
  makeJob,
  makePagedMockTRPC,
  withInfiniteListFilter,
} from "../admin-tabs-mobile-select/jobs-tab.fixtures.js";
import { JobsTab } from "./jobs-tab";

const TAB = <JobsTab timeZone="UTC" />;
describe("JobsTab — truthful partial search", () => {
  function renderPagedTab({ proxy } = makePagedMockTRPC()) {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(TAB, {
      wrapper: ({ children }: { readonly children: ReactNode }) => (
        <QueryClientProvider client={qc}>
          <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
        </QueryClientProvider>
      ),
    });
    return qc;
  }

  it("loads rows beyond the first 50-job page through Load more", async () => {
    renderPagedTab();

    // First page: 50 rows, still a further page.
    expect(await screen.findByTestId("jobs-row-job-000")).toBeInTheDocument();
    expect(screen.getByText("50 loaded, more available")).toBeInTheDocument();

    const user = userEvent.setup();
    const search = screen.getByTestId("jobs-search");
    await user.type(search, "job-049");
    expect(screen.getByText("1 match · 50 loaded, more available")).toBeInTheDocument();
    expect(screen.queryByTestId("jobs-row-job-000")).not.toBeInTheDocument();
    expect(screen.getByTestId("jobs-row-job-049")).toBeInTheDocument();
    await user.clear(search);
    await user.type(search, "missing");
    expect(screen.getByText("0 matches · 50 loaded, more available")).toBeInTheDocument();
    expect(screen.getByText("No matches in the loaded results. Load more.")).toBeInTheDocument();
    await user.clear(search);
    expect(screen.getByText("50 loaded, more available")).toBeInTheDocument();
    await user.type(search, "job-05");
    expect(screen.getByText("0 matches · 50 loaded, more available")).toBeInTheDocument();

    const loadMore = screen.getByRole("button", { name: "Load more" });
    await userEvent.setup().click(loadMore);

    // Second page rows appear and the cursor is exhausted.
    expect(await screen.findByTestId("jobs-row-job-050")).toBeInTheDocument();
    expect(screen.getByText("7 matches · 57 loaded")).toBeInTheDocument();
    await user.clear(search);
    expect(screen.getByText("57 loaded")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).toBeNull();
  });

  it("explicitly identifies a loaded subset before the cursor is exhausted", async () => {
    renderPagedTab();
    expect(await screen.findByTestId("jobs-row-job-000")).toBeInTheDocument();
    expect(screen.getByText("50 loaded, more available")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Load more" })).toBeVisible();
  });

  it("does not claim no matches until the remaining page has been searched", async () => {
    renderPagedTab();
    expect(await screen.findByTestId("jobs-row-job-000")).toBeInTheDocument();
    const user = userEvent.setup();
    const search = screen.getByTestId("jobs-search");
    await user.type(search, "job-05");
    expect(screen.getByText("No matches in the loaded results. Load more.")).toBeInTheDocument();
    expect(screen.queryByText("No failed jobs match the search.")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByTestId("jobs-row-job-050")).toBeInTheDocument();
    expect(screen.getByText("7 matches · 57 loaded")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
    await user.clear(search);
    await user.type(search, "missing");
    expect(screen.getByText("No failed jobs match the search.")).toBeInTheDocument();
  });
  it("keeps the search available when an empty first page is not the end", async () => {
    const mock = withInfiniteListFilter(
      createMockTRPC([
        {
          path: ["admin", "jobs", "listFailed"],
          query: (input: { cursor?: number }) =>
            Promise.resolve(
              input.cursor === 50
                ? { jobs: [makeJob("job-050")], nextCursor: null }
                : { jobs: [], nextCursor: 50 },
            ),
        },
        ...BASE_DESCRIPTORS,
      ]),
    );
    renderPagedTab(mock);
    expect(await screen.findByText("No matches in the loaded results. Load more.")).toBeVisible();
    expect(screen.getByTestId("jobs-search")).toBeEnabled();
    expect(screen.queryByText(/Queue is clean/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByTestId("jobs-row-job-050")).toBeInTheDocument();
  });
  function renderPages(query: (input: { cursor?: number }) => unknown) {
    return renderPagedTab(
      withInfiniteListFilter(
        createMockTRPC([{ path: ["admin", "jobs", "listFailed"], query }, ...BASE_DESCRIPTORS]),
      ),
    );
  }
  it("keeps a partial search result visible when loading more fails", async () => {
    renderPages(({ cursor }) => {
      if (cursor === 50) throw new Error("page failed");
      return { jobs: [makeJob("first")], nextCursor: 50 };
    });
    await screen.findByTestId("jobs-row-first");
    await userEvent.type(screen.getByTestId("jobs-search"), "missing");
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load more jobs.");
    expect(screen.getByText("No matches in the loaded results. Load more.")).toBeVisible();
    expect(screen.queryByText(/Queue is clean/)).toBeNull();
  });
  it("retries only the failed page while retaining rows", async () => {
    const cursors: (number | null)[] = [];
    renderPages(({ cursor }) => {
      cursors.push(cursor ?? null);
      if (cursors.length === 2) throw new Error("page failed");
      return {
        jobs: [makeJob(cursor === 50 ? "older" : "first")],
        nextCursor: cursor === 50 ? null : 50,
      };
    });
    await screen.findByTestId("jobs-row-first");
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load more jobs.");
    expect(screen.getByTestId("jobs-row-first")).toBeVisible();
    expect(screen.queryByTestId("stale-data-notice")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    await screen.findByTestId("jobs-row-older");
    expect(cursors).toEqual([null, 50, 50]);
  });
  it("does not cancel a pending refresh when loading more", async () => {
    const pending = Promise.withResolvers<undefined>();
    const cursors: (number | null)[] = [];
    const qc = renderPages(async ({ cursor }) => {
      cursors.push(cursor ?? null);
      if (cursors.length === 2) await pending.promise;
      return { jobs: [makeJob(cursors.length === 1 ? "first" : "updated")], nextCursor: 50 };
    });
    await screen.findByTestId("jobs-row-first");
    act(() => {
      void qc.invalidateQueries();
    });
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    pending.resolve(undefined);
    await screen.findByTestId("jobs-row-updated");
    expect(cursors).toEqual([null, null]);
  });
});
