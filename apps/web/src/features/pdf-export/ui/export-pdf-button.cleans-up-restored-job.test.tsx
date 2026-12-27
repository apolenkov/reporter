// @vitest-environment jsdom
//
// ExportPdfButton: current-page PDF delivery and retryable error recovery.

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TRPCClientError } from "@trpc/client";
import { type PdfExportJob, pdfExportJobSchema } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../test-utils/mock-trpc";

const toastSuccess = vi.fn<(...args: unknown[]) => void>();
const toastError = vi.fn<(...args: unknown[]) => void>();
const anchorClick = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => {
      toastSuccess(...args);
    },
    error: (...args: unknown[]) => {
      toastError(...args);
    },
  },
}));

import { ExportPdfButton } from "./export-pdf-button";

const REPORT_ID = "11111111-1111-4111-8111-111111111111";
const JOB_ID = "22222222-2222-4222-8222-222222222222";
const ARTIFACT_URL = `/pdfs/${JOB_ID}.pdf`;
const ACTIVE_JOB_STORAGE_KEY = `weeklyreport:pdf-export:active:${REPORT_ID}`;
const STATUS_POLL_INTERVAL_MS = 2000;

const COMPLETED_STATUS_INPUT: PdfExportJob = {
  jobId: JOB_ID,
  reportId: REPORT_ID,
  status: "completed" as const,
  generation: 1,
  artifactUrl: ARTIFACT_URL,
  requestedAt: new Date("2026-04-14T00:00:00Z"),
  completedAt: new Date("2026-04-14T00:00:02Z"),
  checksum: null,
  templateVersion: "1",
};
const COMPLETED_STATUS = pdfExportJobSchema.parse(COMPLETED_STATUS_INPUT);

const RECOVERY_STATUS_INPUT: PdfExportJob = {
  jobId: JOB_ID,
  reportId: REPORT_ID,
  status: "recovery_required" as const,
  generation: 1,
  artifactUrl: null,
  requestedAt: new Date("2026-04-14T00:00:00Z"),
  completedAt: null,
  checksum: null,
  templateVersion: "1",
};
const RECOVERY_STATUS = pdfExportJobSchema.parse(RECOVERY_STATUS_INPUT);

const FAILED_STATUS_INPUT: PdfExportJob = {
  jobId: JOB_ID,
  reportId: REPORT_ID,
  status: "failed",
  generation: 1,
  artifactUrl: null,
  requestedAt: new Date("2026-04-14T00:00:00Z"),
  completedAt: new Date("2026-04-14T00:00:02Z"),
  checksum: null,
  templateVersion: "1",
};
const FAILED_STATUS = pdfExportJobSchema.parse(FAILED_STATUS_INPUT);

const RECOVERY_MESSAGE = "Recovery required — export outcome unknown";

// A stored job whose status query is rejected with a deterministic client
// error (e.g. the durable row is gone or belongs to another user) can never
// resolve — unlike a transient transport failure.
function makeNotFoundStatusError(): TRPCClientError<never> {
  const error = new TRPCClientError<never>("PDF export job was not found.");
  Object.defineProperty(error, "data", {
    value: { httpStatus: 404, code: "NOT_FOUND" },
    configurable: true,
  });
  return error;
}

function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function renderButton(options: {
  readonly statusQuery?: unknown;
  readonly statusQueryByInput?: (input: unknown) => unknown;
  readonly periodStatus?: "open" | "published" | "reopened";
}) {
  const { proxy, captured } = createMockTRPC([
    { path: ["pdfExport", "request"], mutation: true },
    {
      path: ["pdfExport", "status"],
      ...(options.statusQueryByInput
        ? { queryByInput: options.statusQueryByInput }
        : { query: options.statusQuery }),
    },
  ]);

  const statusProcedure = proxy.pdfExport.status;
  const baseQueryOptions = statusProcedure.queryOptions;
  Object.defineProperty(statusProcedure, "queryOptions", {
    configurable: true,
    value: (
      input: Parameters<typeof baseQueryOptions>[0],
      queryOptions?: Parameters<typeof baseQueryOptions>[1],
    ) => ({
      ...baseQueryOptions(input),
      ...queryOptions,
    }),
  });

  const qc = makeQueryClient();

  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={qc}>
        <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }

  const rendered = render(
    <ExportPdfButton reportId={REPORT_ID} periodStatus={options.periodStatus ?? "published"} />,
    { wrapper: Wrapper },
  );

  return { captured, queryClient: qc, ...rendered };
}

describe("ExportPdfButton", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    toastSuccess.mockClear();
    toastError.mockClear();
    anchorClick.mockClear();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(anchorClick);
    vi.unstubAllGlobals();
    window.sessionStorage.clear();
  });

  it.each([
    {
      name: "a deterministic status query error",
      expectedMessage: "PDF export status is no longer available. Please try again.",
      statusQuery: () => {
        throw makeNotFoundStatusError();
      },
    },
    {
      name: "a failed status",
      expectedMessage: "PDF export failed. Please try again.",
      statusQuery: () => FAILED_STATUS,
    },
  ])(
    "cleans up a restored job after $name without a fresh enqueue",
    async ({ expectedMessage, statusQuery }) => {
      // The query error-policy seam logs each terminal failure.
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      window.sessionStorage.setItem(ACTIVE_JOB_STORAGE_KEY, JOB_ID);

      const statusQueryFactory = vi.fn(statusQuery);
      const { captured, queryClient } = renderButton({
        statusQuery: statusQueryFactory,
      });
      const requestMutation = expectDefined(captured["pdfExport.request"]).mutationFn;
      const button = screen.getByRole("button", { name: "Export PDF" });

      await waitFor(() => {
        expect(toastError).toHaveBeenCalledWith(expectedMessage);
        expect(screen.getByRole("alert")).toHaveTextContent(expectedMessage);
        expect(button).not.toHaveAttribute("aria-busy");
        expect(button).toBeEnabled();
      });

      expect(requestMutation).not.toHaveBeenCalled();
      expect(window.sessionStorage.getItem(ACTIVE_JOB_STORAGE_KEY)).toBeNull();

      const statusQueryCache = queryClient.getQueryCache().find({
        queryKey: [["pdfExport", "status"]],
      });
      expect(statusQueryCache).toBeDefined();
      const statusObserver = statusQueryCache?.observers[0];
      expect(statusObserver?.getCurrentResult().isEnabled).toBe(false);
      expect(statusObserver?.getCurrentResult().isFetching).toBe(false);

      const statusQueryCallsAfterCleanup = statusQueryFactory.mock.calls.length;
      await new Promise<void>((resolve) => {
        setTimeout(resolve, STATUS_POLL_INTERVAL_MS + 50);
      });
      expect(statusQueryFactory.mock.calls).toHaveLength(statusQueryCallsAfterCleanup);
    },
  );

  it("surfaces the persistent recovery message, stops polling, and stays retryable", async () => {
    window.sessionStorage.setItem(ACTIVE_JOB_STORAGE_KEY, JOB_ID);

    const statusQueryFactory = vi.fn(() => RECOVERY_STATUS);
    const { captured, queryClient } = renderButton({
      statusQuery: statusQueryFactory,
    });
    const requestMutation = expectDefined(captured["pdfExport.request"]).mutationFn;
    requestMutation.mockResolvedValue({ jobId: JOB_ID });

    const button = screen.getByRole("button", { name: "Export PDF" });
    const message = await screen.findByText(RECOVERY_MESSAGE);
    expect(message).toBeVisible();
    expect(message).toHaveAttribute("role", "alert");

    await waitFor(() => {
      expect(button).not.toHaveAttribute("aria-busy");
      expect(button).toBeEnabled();
    });
    expect(window.sessionStorage.getItem(ACTIVE_JOB_STORAGE_KEY)).toBeNull();
    expect(anchorClick).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();

    const statusQueryCache = queryClient.getQueryCache().find({
      queryKey: [["pdfExport", "status"]],
    });
    const statusObserver = statusQueryCache?.observers[0];
    expect(statusObserver?.getCurrentResult().isEnabled).toBe(false);
    expect(statusObserver?.getCurrentResult().isFetching).toBe(false);

    const callsAfterCleanup = statusQueryFactory.mock.calls.length;
    await new Promise<void>((resolve) => {
      setTimeout(resolve, STATUS_POLL_INTERVAL_MS + 50);
    });
    expect(statusQueryFactory.mock.calls).toHaveLength(callsAfterCleanup);
    expect(message).toBeInTheDocument();

    await userEvent.click(button);
    await waitFor(() => {
      expect(requestMutation).toHaveBeenCalledTimes(1);
    });
    expect(expectDefined(captured["pdfExport.request"]).calls).toEqual([
      { reportId: REPORT_ID, locale: "en" },
    ]);
  });

  it("retains the quarantine notice through pending and failed replacement until a new job is acknowledged", async () => {
    const replacementJobId = "44444444-4444-4444-8444-444444444444";
    const replacement = Promise.withResolvers<{ jobId: string }>();
    const retry = Promise.withResolvers<{ jobId: string }>();
    const statusQuery = vi
      .fn()
      .mockReturnValueOnce(RECOVERY_STATUS)
      .mockReturnValue(
        pdfExportJobSchema.parse({
          ...RECOVERY_STATUS_INPUT,
          jobId: replacementJobId,
          status: "queued",
        }),
      );
    window.sessionStorage.setItem(ACTIVE_JOB_STORAGE_KEY, JOB_ID);
    const { captured } = renderButton({ statusQueryByInput: statusQuery });
    const requestMutation = expectDefined(captured["pdfExport.request"]).mutationFn;
    requestMutation
      .mockImplementationOnce(() => replacement.promise)
      .mockImplementationOnce(() => retry.promise);
    const button = screen.getByRole("button", { name: "Export PDF" });

    expect(await screen.findByText(RECOVERY_MESSAGE)).toBeVisible();
    await waitFor(() => {
      expect(button).toBeEnabled();
    });
    expect(window.sessionStorage.getItem(ACTIVE_JOB_STORAGE_KEY)).toBeNull();
    expect(requestMutation).not.toHaveBeenCalled();

    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(screen.getByText(RECOVERY_MESSAGE)).toBeVisible();
    expect(window.sessionStorage.getItem(ACTIVE_JOB_STORAGE_KEY)).toBeNull();
    await act(async () => {
      replacement.reject(new Error("replacement request failed"));
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith("Failed to start PDF export");
      expect(button).toBeEnabled();
      expect(button).not.toHaveAttribute("aria-busy");
    });
    expect(screen.getByText(RECOVERY_MESSAGE)).toBeVisible();
    expect(window.sessionStorage.getItem(ACTIVE_JOB_STORAGE_KEY)).toBeNull();
    expect(requestMutation).toHaveBeenCalledTimes(1);
    expect(statusQuery).toHaveBeenCalledTimes(1);

    await userEvent.click(button);
    expect(screen.getByText(RECOVERY_MESSAGE)).toBeVisible();
    await act(async () => {
      retry.resolve({ jobId: replacementJobId });
      await Promise.resolve();
    });
    await waitFor(() => {
      expect(screen.queryByText(RECOVERY_MESSAGE)).not.toBeInTheDocument();
      expect(window.sessionStorage.getItem(ACTIVE_JOB_STORAGE_KEY)).toBe(`en:${replacementJobId}`);
    });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(statusQuery).toHaveBeenNthCalledWith(1, { jobId: JOB_ID });
    expect(statusQuery).toHaveBeenNthCalledWith(2, {
      jobId: replacementJobId,
    });
    expect(expectDefined(captured["pdfExport.request"]).calls).toEqual([
      { reportId: REPORT_ID, locale: "en" },
      { reportId: REPORT_ID, locale: "en" },
    ]);
    expect(anchorClick).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it("uses a reduced-motion-safe spinner while the export request is pending", async () => {
    const { captured } = renderButton({ statusQuery: COMPLETED_STATUS });
    expectDefined(captured["pdfExport.request"]).mutationFn.mockImplementation(
      () => new Promise<never>(() => undefined),
    );

    await userEvent.click(screen.getByRole("button", { name: "Export PDF" }));

    const spinner = await waitFor(() => {
      const found = screen
        .getByRole("button", { name: "Export PDF" })
        .querySelector("svg.animate-spin");
      expect(found).not.toBeNull();
      return found;
    });
    expect(spinner).toHaveClass("animate-spin", "motion-reduce:animate-none");
    expect(spinner).not.toHaveAttribute("style");
    expect(spinner?.querySelector("style")).not.toBeInTheDocument();
  });

  it("keeps polling through a transient status error and delivers the same job's artifact once", async () => {
    // The query error-policy seam logs each transient failure.
    vi.spyOn(console, "error").mockImplementation(() => undefined);

    let statusCalls = 0;
    const statusQueryFactory = vi.fn(() => {
      statusCalls += 1;
      if (statusCalls === 1) {
        throw new Error("API restarting");
      }
      return COMPLETED_STATUS;
    });
    const { captured, queryClient } = renderButton({
      statusQuery: statusQueryFactory,
    });
    const requestMutation = expectDefined(captured["pdfExport.request"]).mutationFn;
    requestMutation.mockResolvedValue({ jobId: JOB_ID });

    const button = screen.getByRole("button", { name: "Export PDF" });
    await userEvent.click(button);

    await waitFor(() => {
      expect(requestMutation).toHaveBeenCalledTimes(1);
    });
    expect(window.sessionStorage.getItem(ACTIVE_JOB_STORAGE_KEY)).toBe(`en:${JOB_ID}`);

    // The first status check fails transiently: the stored job survives, the
    // control stays busy, and no failure toast fires — this is not an outcome.
    await waitFor(() => {
      const statusObserver = queryClient
        .getQueryCache()
        .find({ queryKey: [["pdfExport", "status"]] })?.observers[0];
      expect(statusObserver?.getCurrentResult().isError).toBe(true);
    });
    expect(window.sessionStorage.getItem(ACTIVE_JOB_STORAGE_KEY)).toBe(`en:${JOB_ID}`);
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(toastError).not.toHaveBeenCalled();

    // The next check observes the SAME job completed: the artifact is
    // delivered exactly once with no fresh enqueue.
    const link = await screen.findByRole(
      "link",
      { name: "Download PDF" },
      { timeout: STATUS_POLL_INTERVAL_MS * 3 },
    );
    expect(link).toHaveAttribute("href", ARTIFACT_URL);
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(toastSuccess).toHaveBeenCalledTimes(1);
    expect(requestMutation).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage.getItem(ACTIVE_JOB_STORAGE_KEY)).toBeNull();

    const callsAfterDelivery = statusQueryFactory.mock.calls.length;
    await new Promise<void>((resolve) => {
      setTimeout(resolve, STATUS_POLL_INTERVAL_MS + 50);
    });
    expect(statusQueryFactory.mock.calls).toHaveLength(callsAfterDelivery);
    expect(anchorClick).toHaveBeenCalledTimes(1);
  });

  it("on a sustained status poll outage: keeps polling and stays busy without an error toast", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const openMock = vi.fn();
    vi.stubGlobal("open", openMock);

    const statusQueryFactory = vi.fn(() => {
      throw new Error("poll failed");
    });
    const { captured, queryClient } = renderButton({
      statusQuery: statusQueryFactory,
    });
    expectDefined(captured["pdfExport.request"]).mutationFn.mockResolvedValue({
      jobId: JOB_ID,
    });

    const button = screen.getByRole("button", { name: "Export PDF" });
    await userEvent.click(button);

    await waitFor(() => {
      const statusObserver = queryClient
        .getQueryCache()
        .find({ queryKey: [["pdfExport", "status"]] })?.observers[0];
      expect(statusObserver?.getCurrentResult().isError).toBe(true);
    });
    expect(toastError).not.toHaveBeenCalled();
    expect(openMock).not.toHaveBeenCalled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(window.sessionStorage.getItem(ACTIVE_JOB_STORAGE_KEY)).toBe(`en:${JOB_ID}`);

    const callsAtError = statusQueryFactory.mock.calls.length;
    await new Promise<void>((resolve) => {
      setTimeout(resolve, STATUS_POLL_INTERVAL_MS + 50);
    });
    expect(statusQueryFactory.mock.calls.length).toBeGreaterThan(callsAtError);
  });

  it("on failed job status: error toast fires and the button returns to idle without a tab", async () => {
    const openMock = vi.fn();
    vi.stubGlobal("open", openMock);

    const { captured } = renderButton({
      statusQuery: FAILED_STATUS,
    });
    expectDefined(captured["pdfExport.request"]).mutationFn.mockResolvedValue({
      jobId: JOB_ID,
    });

    const button = screen.getByRole("button", { name: "Export PDF" });
    await userEvent.click(button);

    await waitFor(() => {
      expect(toastError).toHaveBeenCalled();
    });
    expect(toastError.mock.calls[0]?.[0]).toMatch(/pdf export failed/i);
    expect(openMock).not.toHaveBeenCalled();

    await waitFor(() => {
      expect(button).not.toHaveAttribute("aria-busy");
      expect(button).not.toBeDisabled();
    });
  });
});
