// The queue and the search of failed jobs live in the page address.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FailedJob } from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";

const navigation = vi.hoisted(() => ({
  search: "",
  replace: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin",
  useRouter: () => ({ replace: navigation.replace }),
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

import {
  BASE_DESCRIPTORS,
  makeJob,
  withInfiniteListFilter,
} from "../admin-tabs-mobile-select/jobs-tab.fixtures.js";
import { JobsTab } from "../jobs-tab/jobs-tab";

beforeEach(() => {
  navigation.search = "";
  navigation.replace.mockReset();
});

function renderTab(jobs: FailedJob[]) {
  const listQuery = vi.fn(() => Promise.resolve({ jobs: [...jobs], nextCursor: null }));
  const { proxy } = withInfiniteListFilter(
    createMockTRPC([
      { path: ["admin", "jobs", "listFailed"], query: listQuery },
      ...BASE_DESCRIPTORS,
    ]),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <TRPCProxyContext.Provider value={proxy}>
        <JobsTab timeZone="Europe/Moscow" />
      </TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
  return { listQuery };
}

describe("JobsTab — search address", () => {
  it("restores and writes the search query in the page address", async () => {
    navigation.search = "tab=jobs&jobsSearch=job-049";
    renderTab([
      makeJob("job-049", { failedReason: "first failure" }),
      makeJob("job-050", { failedReason: "second failure" }),
    ]);

    expect(await screen.findByTestId("jobs-row-job-049")).toBeInTheDocument();
    expect(screen.queryByTestId("jobs-row-job-050")).not.toBeInTheDocument();
    const search = screen.getByTestId("jobs-search");
    expect(search).toHaveValue("job-049");

    fireEvent.change(search, { target: { value: "job-050" } });

    expect(screen.getByTestId("jobs-row-job-050")).toBeInTheDocument();
    const call = navigation.replace.mock.calls.at(-1);
    const url = String(call?.[0]);
    expect(url.startsWith("/admin?")).toBe(true);
    expect(new URLSearchParams(url.slice("/admin?".length)).get("jobsSearch")).toBe("job-050");
  });

  it("restores the selected queue from the address", async () => {
    navigation.search = "tab=jobs&jobsQueue=pdf-export";
    const { listQuery } = renderTab([makeJob("pdf-failure", { failedReason: "renderer is down" })]);

    expect(await screen.findByTestId("jobs-row-pdf-failure")).toBeInTheDocument();
    expect(screen.getByLabelText("Queue")).toHaveValue("pdf-export");
    expect(listQuery).toHaveBeenCalledWith(expect.objectContaining({ queue: "pdf-export" }));
  });

  it("writes a selected queue to the address", async () => {
    const user = userEvent.setup();
    renderTab([]);
    await screen.findByText(/No failed email reminder jobs/);

    await user.selectOptions(screen.getByLabelText("Queue"), "pdf-export");

    const call = navigation.replace.mock.calls.at(-1);
    const url = String(call?.[0]);
    expect(url.startsWith("/admin?")).toBe(true);
    expect(new URLSearchParams(url.slice("/admin?".length)).get("jobsQueue")).toBe("pdf-export");
  });
});
