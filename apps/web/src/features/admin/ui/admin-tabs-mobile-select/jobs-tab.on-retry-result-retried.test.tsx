// Stub tRPC proxy; drive captured mutationFn, not a real network.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { FailedJob } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";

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

const toastSuccess = vi.fn<(...args: unknown[]) => void>();
const toastError = vi.fn<(...args: unknown[]) => void>();
const toastInfo = vi.fn<(...args: unknown[]) => void>();
vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => {
      toastSuccess(...args);
    },
    error: (...args: unknown[]) => {
      toastError(...args);
    },
    info: (...args: unknown[]) => {
      toastInfo(...args);
    },
  },
}));

vi.mock("../../../../shared/lib/errors/client-error-reporting", () => ({
  logClientError: vi.fn(),
  formatClientErrorMessage: vi.fn(),
}));

import { JobsTab } from "../jobs-tab/jobs-tab";
import { BASE_DESCRIPTORS, makeJob, withInfiniteListFilter } from "./jobs-tab.fixtures.js";

function makeMockTRPC(jobs: FailedJob[]) {
  const listQuery = vi.fn(() => Promise.resolve({ jobs: [...jobs], nextCursor: null }));
  const mock = withInfiniteListFilter(
    createMockTRPC([
      {
        path: ["admin", "jobs", "listFailed"],
        query: listQuery,
      },
      ...BASE_DESCRIPTORS,
    ]),
  );
  return { ...mock, listQuery };
}

function renderTab(jobs: FailedJob[]) {
  const { proxy, captured, listQuery } = makeMockTRPC(jobs);
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }
  render(<JobsTab timeZone="Europe/Moscow" />, { wrapper: Wrapper });
  return { captured, listQuery };
}

describe("JobsTab — BullMQ DLQ admin UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("on retry result {retried: false}: info toast (job no longer exists)", async () => {
    const { captured } = renderTab([makeJob("job-9")]);
    expectDefined(captured["admin.jobs.retryFailed"]).mutationFn.mockResolvedValue({
      retried: false,
      jobId: "job-9",
    });

    const row9 = await screen.findByTestId("jobs-row-job-9");
    await userEvent.click(within(row9).getByRole("button", { name: /^Retry job from/ }));

    await waitFor(() => {
      expect(toastInfo).toHaveBeenCalled();
    });
  });

  it("on retry result {removed: true}: info toast explains stale job cleanup", async () => {
    const { captured } = renderTab([makeJob("job-stale")]);
    expectDefined(captured["admin.jobs.retryFailed"]).mutationFn.mockResolvedValue({
      retried: false,
      removed: true,
      reason: "Reminder execution missing.",
      jobId: "job-stale",
    });

    const staleRow = await screen.findByTestId("jobs-row-job-stale");
    await userEvent.click(within(staleRow).getByRole("button", { name: /^Retry job from/ }));

    await waitFor(() => {
      expect(toastInfo).toHaveBeenCalledWith(
        expect.stringMatching(
          /^Job “send-reminder-email” from .+ \(error: SMTP timeout connecting to mailhog:1025\) deleted: Reminder execution missing\.$/,
        ),
      );
    });
  });

  it("confirms removal with the selected queue and job, then refreshes the UI", async () => {
    const jobs = [makeJob("job-remove")];
    const { captured, listQuery } = renderTab(jobs);
    const removeMutationFn = expectDefined(captured["admin.jobs.removeFailed"]).mutationFn;
    removeMutationFn.mockImplementation(() => {
      jobs.splice(0);
      return Promise.resolve({ removed: true, jobId: "job-remove" });
    });

    await screen.findByTestId("jobs-row-job-remove");
    await userEvent.selectOptions(screen.getByLabelText("Queue"), "pdf-export");
    const callsBeforeRemove = listQuery.mock.calls.length;
    const removeRow = await screen.findByTestId("jobs-row-job-remove");
    await userEvent.click(
      within(removeRow).getByRole("button", { name: /^Delete failed job from/ }),
    );

    const dialog = await screen.findByRole("alertdialog", {
      name: "Delete failed job?",
    });
    expect(dialog).toHaveTextContent(/Job “send-reminder-email” from .+ \(error: SMTP timeout/);
    expect(dialog).not.toHaveTextContent("job-remove");
    expect(removeMutationFn).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(removeMutationFn).toHaveBeenCalledOnce();
    });
    expect(removeMutationFn.mock.calls[0]?.[0]).toEqual({
      queue: "pdf-export",
      jobId: "job-remove",
    });
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(toastSuccess).toHaveBeenCalledWith(
      expect.stringMatching(
        /^Job “send-reminder-email” from .+ \(error: SMTP timeout connecting to mailhog:1025\) deleted from failed jobs\.$/,
      ),
    );
    await waitFor(() => {
      expect(listQuery).toHaveBeenCalledTimes(callsBeforeRemove + 1);
    });
    expect(screen.queryByTestId("jobs-row-job-remove")).not.toBeInTheDocument();
    expect(screen.getByText("No failed PDF export jobs. Queue is clean.")).toBeInTheDocument();
  });

  it("cancels removal without invoking the mutation", async () => {
    const { captured } = renderTab([makeJob("job-cancel")]);
    const removeMutationFn = expectDefined(captured["admin.jobs.removeFailed"]).mutationFn;

    const cancelRow = await screen.findByTestId("jobs-row-job-cancel");
    await userEvent.click(
      within(cancelRow).getByRole("button", { name: /^Delete failed job from/ }),
    );
    const dialog = await screen.findByRole("alertdialog", {
      name: "Delete failed job?",
    });
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(removeMutationFn).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(within(cancelRow).getByRole("button", { name: /^Retry job from/ })).toBeEnabled();
  });

  it("renders the queue header so the head knows which queue is shown", async () => {
    renderTab([]);
    expect(await screen.findByRole("heading", { name: /Failed Jobs/i })).toBeInTheDocument();
  });
});
