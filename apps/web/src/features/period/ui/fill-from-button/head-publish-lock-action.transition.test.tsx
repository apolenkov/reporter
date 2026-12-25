// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TRPCClientError } from "@trpc/client";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SessionContext } from "../../../../shared/lib/auth/session-provider";
import { logClientError } from "../../../../shared/lib/errors/client-error-reporting";
import { invalidatePeriodLifecycle } from "../../../../shared/lib/query/cache-keys";
import { makeQueryClient } from "../../../../shared/lib/query/query-client";
import { TRPCProxyContext, useTRPC } from "../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../test-utils/mock-trpc";
import { HeadPublishLockAction } from "./head-publish-lock-action";

vi.mock("../../../../shared/lib/query/cache-keys", () => ({
  invalidatePeriodLifecycle: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("../../../../shared/lib/errors/client-error-reporting", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../../../shared/lib/errors/client-error-reporting")
  >()),
  logClientError: vi.fn(),
}));

vi.mock("../../../report-sections", () => ({
  mapWeeklyReport: (data: { reportId: string }) => ({
    submissionCount: 1,
    totalLeads: 1,
    products: [{}],
    period: {
      reportId: data.reportId,
      periodStatus: "open",
    },
  }),
  reportHasContent: () => false,
}));

vi.mock("../periods-tab/publish-lock-button", () => ({
  PublishLockButton: ({
    canPublish,
    failure,
    onPublish,
  }: {
    readonly canPublish: boolean;
    readonly failure?: string;
    readonly onPublish: (onSuccess: () => void) => void;
  }) => (
    <>
      <button
        type="button"
        disabled={!canPublish}
        onClick={() => {
          onPublish(() => undefined);
        }}
      >
        {canPublish ? "Publish" : "Nothing to publish"}
      </button>
      <output>{failure}</output>
    </>
  ),
}));

const NOTHING_OMITTED = { risks: 0, decisions: 0, unknown: false };

const pending = new Promise<never>(() => undefined);

function makeBadRequestError(): TRPCClientError<never> {
  const error = new TRPCClientError<never>("load failed");
  Object.defineProperty(error, "data", {
    configurable: true,
    value: { code: "BAD_REQUEST", httpStatus: 400 },
  });
  return error;
}

function reportQueryFixture(input: unknown) {
  const reportId = (input as { reportId: string }).reportId;
  if (reportId === "report-a") {
    return {
      status: "active",
      recordOmissions: NOTHING_OMITTED,
      reportId: "report-a",
    };
  }
  if (reportId === "report-error") {
    return Promise.reject(makeBadRequestError());
  }
  return pending;
}

function makeHarness(queryByInput: (input: unknown) => unknown = reportQueryFixture) {
  const { proxy, captured } = createMockTRPC([
    {
      path: ["weeklyReport", "get"],
      queryByInput,
    },
    { path: ["period", "publish"], mutation: true },
    { path: ["period", "reopen"], mutation: true },
  ]);
  const client = makeQueryClient();

  function Providers({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <SessionContext.Provider
          value={{
            user: {
              id: "head-user",
              name: "Test Head",
              email: "head@example.com",
              role: "head",
            },
            organization: null,
            isLoading: false,
            isAuthenticated: true,
          }}
        >
          <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
        </SessionContext.Provider>
      </QueryClientProvider>
    );
  }

  return { Providers, captured, client };
}

function ConditionalPublishAction({ reportId }: { readonly reportId: string }) {
  const trpc = useTRPC();
  const ownerQ = useQuery(trpc.weeklyReport.get.queryOptions({ reportId }));

  return ownerQ.isLoading ? (
    <span>Header loading</span>
  ) : (
    <HeadPublishLockAction reportId={reportId} />
  );
}

async function removesStalePublishTrigger(): Promise<void> {
  const { Providers } = makeHarness();
  const rendered = render(<HeadPublishLockAction reportId="report-a" />, {
    wrapper: Providers,
  });
  expect(await screen.findByRole("button", { name: /^publish$/i })).toBeEnabled();
  rendered.rerender(<HeadPublishLockAction reportId="report-b" />);
  await waitFor(() => {
    expect(screen.queryByRole("button", { name: /publish|reopen/i })).not.toBeInTheDocument();
  });
}

async function invalidatesAfterPublishSuccess(): Promise<void> {
  const { Providers, captured } = makeHarness();
  render(<HeadPublishLockAction reportId="report-a" />, {
    wrapper: Providers,
  });
  await screen.findByRole("button", { name: /^publish$/i });
  const onSuccess = expectDefined(captured["period.publish"]).lastOptions.onSuccess as
    (() => void) | undefined;
  act(() => {
    expectDefined(onSuccess)();
  });
  expect(invalidatePeriodLifecycle).toHaveBeenCalledTimes(1);
}

async function publishFailsWith(error: Error): Promise<void> {
  const { Providers, captured } = makeHarness();
  expectDefined(captured["period.publish"]).mutationFn.mockRejectedValue(error);
  render(<HeadPublishLockAction reportId="report-a" />, {
    wrapper: Providers,
  });
  await userEvent.click(await screen.findByRole("button", { name: /^publish$/i }));
}

async function preservesProjectionOnPublishFailure(): Promise<void> {
  await publishFailsWith(new Error("publish failed"));
  await waitFor(() => {
    expect(screen.getByRole("status")).toHaveTextContent("Failed to publish period");
  });
  expect(invalidatePeriodLifecycle).not.toHaveBeenCalled();
  expect(toast.error).not.toHaveBeenCalled();
}

async function mapsTransportFailure(): Promise<void> {
  await publishFailsWith(new TypeError("Failed to fetch"));
  await waitFor(() => {
    expect(screen.getByRole("status")).toHaveTextContent("Failed to publish period");
  });
}

async function keepsRefusalWhenReportReloadFails(): Promise<void> {
  let reportFails = false;
  const { Providers, captured, client } = makeHarness((input) =>
    reportFails ? Promise.reject(makeBadRequestError()) : reportQueryFixture(input),
  );
  expectDefined(captured["period.publish"]).mutationFn.mockRejectedValue(
    new Error("publish failed"),
  );
  render(<HeadPublishLockAction reportId="report-a" />, { wrapper: Providers });
  await userEvent.click(await screen.findByRole("button", { name: /^publish$/i }));
  await waitFor(() => {
    expect(screen.getByRole("status")).toHaveTextContent("Failed to publish period");
  });

  reportFails = true;
  await act(() => client.refetchQueries());

  await waitFor(() => {
    expect(logClientError).toHaveBeenCalled();
  });
  expect(screen.getByRole("status")).toHaveTextContent("Failed to publish period");
}

async function exposesQueryRecovery(): Promise<void> {
  const { Providers } = makeHarness();
  render(<HeadPublishLockAction reportId="report-error" />, {
    wrapper: Providers,
  });

  const retry = await screen.findByRole("button", {
    name: "Retry loading publish controls",
  });
  expect(retry).toHaveTextContent("Retry loading");
  expect(retry).not.toHaveAttribute("title");
  expect(screen.getByRole("alert")).toHaveTextContent("Publish controls could not be loaded");
  expect(logClientError).toHaveBeenCalledWith(
    "period.publish_controls.load_failed",
    expect.objectContaining({ message: "load failed" }),
    {
      component: "HeadPublishLockAction",
      procedure: "weeklyReport.get",
      reportId: "report-error",
    },
  );
}

async function requiresExplicitRetryAfterTerminalError(): Promise<void> {
  const queryByInput = vi.fn((input: unknown) => {
    const reportId = (input as { reportId: string }).reportId;
    if (reportId !== "report-error") return pending;
    return queryByInput.mock.calls.length === 1
      ? Promise.reject(makeBadRequestError())
      : Promise.resolve({
          status: "active",
          recordOmissions: NOTHING_OMITTED,
          reportId,
        });
  });
  const { Providers } = makeHarness(queryByInput);
  const user = userEvent.setup();

  render(<ConditionalPublishAction reportId="report-error" />, {
    wrapper: Providers,
  });

  const retry = await screen.findByRole("button", {
    name: "Retry loading publish controls",
  });
  expect(queryByInput).toHaveBeenCalledTimes(1);

  await user.click(retry);
  await waitFor(() => {
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
    expect(queryByInput).toHaveBeenCalledTimes(2);
  });
}

describe("HeadPublishLockAction report-key transitions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("removes the report A publish trigger while report B is pending", removesStalePublishTrigger);
  it("invalidates all report projections after publish success", invalidatesAfterPublishSuccess);
  it(
    "does not invalidate report projections after publish failure",
    preservesProjectionOnPublishFailure,
  );
  it("maps a transport failure to the publish-specific message", mapsTransportFailure);
  it(
    "keeps a refused publish visible when the report reload fails",
    keepsRefusalWhenReportReloadFails,
  );
  it("keeps a visible recovery action after the report query fails", exposesQueryRecovery);
  it(
    "requires an explicit retry after a cached terminal report error",
    requiresExplicitRetryAfterTerminalError,
  );
});
