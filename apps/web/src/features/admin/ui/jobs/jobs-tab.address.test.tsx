// The queue and the search of failed jobs live in the page address.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FailedJob, PdfRecoveryJob } from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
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

const RECOVERY_JOB: PdfRecoveryJob = {
  jobId: "de305d54-75b4-431b-adb2-eb6b9e546014",
  reportId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  reportPeriodStart: new Date("2026-04-27T00:00:00.000Z"),
  reportPeriodEnd: new Date("2026-05-03T00:00:00.000Z"),
  generation: 2,
  requestedBy: "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
  requesterName: "Synthetic requester",
  status: "recovery_required",
  createdAt: new Date("2026-05-01T09:00:00.000Z"),
};

function renderTab(jobs: FailedJob[], recoveryJobs: readonly PdfRecoveryJob[] = []) {
  const recoveryQuery = vi.fn(() =>
    Promise.resolve({ jobs: recoveryJobs, nextCursor: null, organizationTimeZone: "UTC" }),
  );
  const listQuery = vi.fn(() => Promise.resolve({ jobs: [...jobs], nextCursor: null }));
  const { proxy, captured } = withInfiniteListFilter(
    createMockTRPC([
      { path: ["admin", "jobs", "listFailed"], query: listQuery },
      ...BASE_DESCRIPTORS.filter(
        (item) => !item.path.includes("listPdfRecovery") && !item.path.includes("retryPdfRecovery"),
      ),
      { path: ["admin", "jobs", "listPdfRecovery"], query: recoveryQuery },
      { path: ["admin", "jobs", "retryPdfRecovery"], mutation: true },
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
  return { listQuery, recoveryQuery, captured };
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

  it("opens DB-only PDF failures and retries the exact generation inside Tasks", async () => {
    navigation.search = "tab=jobs&jobsQueue=pdf-export";
    const { captured, recoveryQuery } = renderTab([], [RECOVERY_JOB]);
    const retry = expectDefined(captured["admin.jobs.retryPdfRecovery"]);
    retry.mutationFn.mockResolvedValue({ jobId: RECOVERY_JOB.jobId, outcome: "retried" });
    const row = await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
    expect(within(row).getByText(/Synthetic requester/u)).toBeVisible();
    expect(recoveryQuery).toHaveBeenCalledTimes(1);
    await userEvent.click(within(row).getByRole("button", { name: /Retry PDF export/ }));
    await waitFor(() => {
      expect(retry.calls).toEqual([{ jobId: RECOVERY_JOB.jobId, expectedGeneration: 2 }]);
    });
  });

  it("keeps canonical durable retry even if a retained queue ID matches", async () => {
    navigation.search = "tab=jobs&jobsQueue=pdf-export";
    const duplicated = `${RECOVERY_JOB.jobId}-g${RECOVERY_JOB.generation}`;
    const { captured } = renderTab([makeJob(duplicated)], [RECOVERY_JOB]);
    const retry = expectDefined(captured["admin.jobs.retryPdfRecovery"]);
    const pending = Promise.withResolvers<{ jobId: string; outcome: "retried" }>();
    retry.mutationFn.mockImplementationOnce(() => pending.promise);
    expect(await screen.findByTestId(`jobs-row-${duplicated}`)).toBeInTheDocument();
    const row = await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
    expect(screen.getByText("Failed PDF exports in the database")).toBeVisible();
    await userEvent.dblClick(within(row).getByRole("button", { name: /Retry PDF export/ }));
    await waitFor(() => {
      expect(retry.calls).toEqual([{ jobId: RECOVERY_JOB.jobId, expectedGeneration: 2 }]);
    });
    await act(async () => {
      pending.resolve({ jobId: RECOVERY_JOB.jobId, outcome: "retried" });
      await Promise.resolve();
    });
    expect(retry.calls).toHaveLength(1);
    expect(expectDefined(captured["admin.jobs.retryFailed"]).mutationFn).not.toHaveBeenCalled();
  });

  it("adds no empty durable section to the PDF queue", async () => {
    navigation.search = "tab=jobs&jobsQueue=pdf-export";
    const { recoveryQuery } = renderTab([]);
    await screen.findByText("No retained failed PDF jobs in the queue.");
    await waitFor(() => {
      expect(recoveryQuery).toHaveBeenCalledTimes(1);
      expect(screen.queryByTestId("pdf-recovery-section")).not.toBeInTheDocument();
    });
  });

  it("does not hide a durable failure because the queue shows another generation", async () => {
    navigation.search = "tab=jobs&jobsQueue=pdf-export";
    const other = `${RECOVERY_JOB.jobId}-g1`;
    renderTab([makeJob(other)], [RECOVERY_JOB]);
    expect(await screen.findByTestId(`jobs-row-${other}`)).toBeInTheDocument();
    expect(await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`)).toBeVisible();
  });

  it("keeps the durable recovery list out of other queues", async () => {
    const { recoveryQuery } = renderTab([], [RECOVERY_JOB]);
    await screen.findByText(/No failed email reminder jobs/);
    expect(screen.queryByTestId("pdf-recovery-section")).not.toBeInTheDocument();
    expect(recoveryQuery).not.toHaveBeenCalled();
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
