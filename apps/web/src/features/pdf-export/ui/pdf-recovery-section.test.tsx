// @vitest-environment jsdom
//
// PdfRecoverySection: DB-backed quarantined-export list + generation-bound retry.

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { PdfRecoveryJob } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";
import { logClientError } from "../../../shared/lib/errors/client-error-reporting";
import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import { createMockTRPC, type ProcedureDescriptor } from "../../../test-utils/mock-trpc";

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

vi.mock("../../../shared/lib/errors/client-error-reporting", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../../shared/lib/errors/client-error-reporting")>()),
  logClientError: vi.fn(),
}));

import { PdfRecoverySection } from "./pdf-recovery-section";

const RECOVERY_JOB: PdfRecoveryJob = {
  jobId: "de305d54-75b4-431b-adb2-eb6b9e546014",
  reportId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  reportPeriodStart: new Date("2026-04-27T00:00:00.000Z"),
  reportPeriodEnd: new Date("2026-05-03T00:00:00.000Z"),
  generation: 2,
  requestedBy: "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
  requesterName: "Head User",
  status: "recovery_required",
  createdAt: new Date("2026-05-01T09:00:00.000Z"),
};

// A terminally failed durable row whose queue job may already be pruned.
const FAILED_JOB: PdfRecoveryJob = {
  jobId: "de305d54-75b4-431b-adb2-eb6b9e546015",
  reportId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  reportPeriodStart: new Date("2026-04-27T00:00:00.000Z"),
  reportPeriodEnd: new Date("2026-05-03T00:00:00.000Z"),
  generation: 3,
  requestedBy: "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
  requesterName: "Head User",
  status: "failed",
  createdAt: new Date("2026-05-02T09:00:00.000Z"),
};

const TIME_ZONE = "Europe/Moscow";

function withTimeZone(query: unknown): unknown {
  if (typeof query !== "function") return query;
  return async (input: unknown) => {
    const page = await (query as (value: unknown) => Promise<Record<string, unknown>>)(input);
    return { ...page, organizationTimeZone: TIME_ZONE };
  };
}

function makeRecoveryMockTRPC(recoveryQuery: ProcedureDescriptor["query"]) {
  return createMockTRPC([
    { path: ["admin", "jobs", "listPdfRecovery"], query: withTimeZone(recoveryQuery) },
    { path: ["admin", "jobs", "retryPdfRecovery"], mutation: true as const },
  ]);
}

function renderSection(recoveryQuery: ProcedureDescriptor["query"]) {
  const { proxy, captured } = makeRecoveryMockTRPC(recoveryQuery);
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
  render(<PdfRecoverySection />, { wrapper: Wrapper });
  return { captured };
}

const waitForCalls = (mock: unknown, times: number) =>
  waitFor(() => {
    expect(mock).toHaveBeenCalledTimes(times);
  });

describe("PdfRecoverySection — DB-backed recovery list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists a quarantined export row with the report week link and requester name", async () => {
    const recoveryQuery = vi.fn(() => Promise.resolve({ jobs: [RECOVERY_JOB], nextCursor: null }));
    renderSection(recoveryQuery);

    const row = await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
    expect(within(row).getByRole("link", { name: "Week 18, Apr 27–May 3, 2026" })).toHaveAttribute(
      "href",
      `/reports/${RECOVERY_JOB.reportId}`,
    );
    expect(within(row).getByText(/Head User/)).toBeInTheDocument();
    expect(within(row).queryByText(RECOVERY_JOB.jobId)).toBeNull();
    expect(within(row).queryByText(RECOVERY_JOB.reportId)).toBeNull();
    expect(within(row).queryByText(RECOVERY_JOB.requestedBy)).toBeNull();
    expect(recoveryQuery).toHaveBeenCalledTimes(1);
  });

  it("shows a placeholder instead of crashing when the requester name is empty", async () => {
    renderSection(() =>
      Promise.resolve({ jobs: [{ ...RECOVERY_JOB, requesterName: "" }], nextCursor: null }),
    );

    const row = await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
    expect(within(row).getByText(/Name not specified/)).toBeInTheDocument();
  });

  it("shows the Russian placeholder for an empty requester name", async () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const { proxy } = createMockTRPC([
      {
        path: ["admin", "jobs", "listPdfRecovery"],
        query: () =>
          Promise.resolve({
            jobs: [{ ...RECOVERY_JOB, requesterName: "" }],
            nextCursor: null,
            organizationTimeZone: TIME_ZONE,
          }),
      },
      { path: ["admin", "jobs", "retryPdfRecovery"], mutation: true },
    ]);
    render(
      <I18nProvider initialLocale="ru">
        <QueryClientProvider client={qc}>
          <TRPCProxyContext.Provider value={proxy}>
            <PdfRecoverySection />
          </TRPCProxyContext.Provider>
        </QueryClientProvider>
      </I18nProvider>,
    );

    const row = await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
    expect(within(row).getByText(/Имя не указано/)).toBeInTheDocument();
  });

  it("keeps raw identifiers in details and copies the exact recovery codes", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    renderSection(() => Promise.resolve({ jobs: [RECOVERY_JOB], nextCursor: null }));
    const row = await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);

    await user.click(within(row).getByRole("button", { name: "Details: show" }));
    const details = screen.getByRole("region", {
      name: "Export details for Week 18, Apr 27–May 3, 2026",
    });
    expect(within(details).getByText(RECOVERY_JOB.jobId)).toBeInTheDocument();
    expect(within(details).getByText(RECOVERY_JOB.reportId)).toBeInTheDocument();
    expect(within(details).getByText(RECOVERY_JOB.requestedBy)).toBeInTheDocument();
    expect(within(details).getByText(String(RECOVERY_JOB.generation))).toBeInTheDocument();

    await user.click(within(details).getByRole("button", { name: "Copy export details" }));
    expect(writeText).toHaveBeenCalledOnce();
    expect(JSON.parse(writeText.mock.calls[0]?.[0] ?? "{}")).toEqual({
      jobId: RECOVERY_JOB.jobId,
      reportId: RECOVERY_JOB.reportId,
      generation: RECOVERY_JOB.generation,
      requestedBy: RECOVERY_JOB.requestedBy,
      status: RECOVERY_JOB.status,
      createdAt: RECOVERY_JOB.createdAt.toISOString(),
    });
    expect(within(details).getByRole("status")).toHaveTextContent("Copied");
  });

  it("lists a terminally failed export with its status and retries its listed generation", async () => {
    const { captured } = renderSection(() =>
      Promise.resolve({ jobs: [RECOVERY_JOB, FAILED_JOB], nextCursor: null }),
    );
    const retryFn = expectDefined(captured["admin.jobs.retryPdfRecovery"]).mutationFn;
    retryFn.mockResolvedValue({
      jobId: FAILED_JOB.jobId,
      outcome: "retried",
    });

    const quarantinedRow = await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
    const failedRow = await screen.findByTestId(`pdf-recovery-row-${FAILED_JOB.jobId}`);
    expect(within(failedRow).getByText("Failed")).toBeInTheDocument();
    expect(within(quarantinedRow).getByText("Recovery required")).toBeInTheDocument();

    await userEvent.click(within(failedRow).getByRole("button", { name: /Retry PDF export for/ }));

    await waitForCalls(retryFn, 1);
    expect(retryFn.mock.calls[0]?.[0]).toEqual({
      jobId: FAILED_JOB.jobId,
      expectedGeneration: FAILED_JOB.generation,
    });
  });

  it("renders the empty state when nothing awaits recovery", async () => {
    renderSection(() => Promise.resolve({ jobs: [], nextCursor: null }));

    expect(await screen.findByText("No failed exports.")).toBeInTheDocument();
  });

  it("points to a report as the place where exports start", async () => {
    renderSection(() => Promise.resolve({ jobs: [], nextCursor: null }));

    expect(
      await screen.findByRole("link", {
        name: "Exports are generated from a report",
      }),
    ).toHaveAttribute("href", "/reports");
  });

  it("posts {jobId, expectedGeneration} taken from the listed row on retry", async () => {
    const { captured } = renderSection(() =>
      Promise.resolve({ jobs: [RECOVERY_JOB], nextCursor: null }),
    );
    const retryFn = expectDefined(captured["admin.jobs.retryPdfRecovery"]).mutationFn;
    retryFn.mockResolvedValue({
      jobId: RECOVERY_JOB.jobId,
      outcome: "retried",
    });

    const row = await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
    await userEvent.click(
      within(row).getByRole("button", {
        name: /Retry PDF export for/,
      }),
    );

    await waitForCalls(retryFn, 1);
    expect(retryFn.mock.calls[0]?.[0]).toEqual({
      jobId: RECOVERY_JOB.jobId,
      expectedGeneration: RECOVERY_JOB.generation,
    });
  });

  it("refreshes the recovery list once the retry settles", async () => {
    let listed = true;
    const recoveryQuery = vi.fn(() =>
      Promise.resolve({ jobs: listed ? [RECOVERY_JOB] : [], nextCursor: null }),
    );
    const { captured } = renderSection(recoveryQuery);
    expectDefined(captured["admin.jobs.retryPdfRecovery"]).mutationFn.mockResolvedValue({
      jobId: RECOVERY_JOB.jobId,
      outcome: "retried",
    });

    const row = await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
    const period = within(row).getByRole("link").textContent;
    listed = false;
    await userEvent.click(
      screen.getByRole("button", {
        name: /Retry PDF export for/,
      }),
    );

    await waitForCalls(recoveryQuery, 2);
    await waitFor(() => {
      expect(screen.queryByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`)).toBeNull();
    });
    expect(toastSuccess).toHaveBeenCalledWith(
      `Export for ${period} advanced to a fresh generation.`,
    );
    expect(period).toMatch(/^Week /u);
  });

  it.each(["already-advanced", "ineligible"] as const)(
    "reports the %s outcome as info, not success",
    async (outcome) => {
      const { captured } = renderSection(() =>
        Promise.resolve({ jobs: [RECOVERY_JOB], nextCursor: null }),
      );
      expectDefined(captured["admin.jobs.retryPdfRecovery"]).mutationFn.mockResolvedValue({
        jobId: RECOVERY_JOB.jobId,
        outcome,
      });

      const row = await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
      await userEvent.click(
        within(row).getByRole("button", {
          name: /Retry PDF export for/,
        }),
      );

      await waitFor(() => {
        expect(toastInfo).toHaveBeenCalled();
      });
      expect(toastSuccess).not.toHaveBeenCalled();
    },
  );

  it("loads the next recovery page on request and keeps the total open until the last page", async () => {
    const cursor = {
      createdAt: RECOVERY_JOB.createdAt,
      jobId: RECOVERY_JOB.jobId,
    };
    const recoveryQuery = vi.fn((input: unknown) =>
      Promise.resolve(
        (input as { cursor?: unknown }).cursor === undefined
          ? { jobs: [RECOVERY_JOB], nextCursor: cursor }
          : { jobs: [FAILED_JOB], nextCursor: null },
      ),
    );
    renderSection(recoveryQuery);

    await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
    expect(screen.getByText("1 loaded · more available")).toBeInTheDocument();
    expect(screen.queryByTestId(`pdf-recovery-row-${FAILED_JOB.jobId}`)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Load more" }));

    await screen.findByTestId(`pdf-recovery-row-${FAILED_JOB.jobId}`);
    expect(recoveryQuery).toHaveBeenLastCalledWith(expect.objectContaining({ cursor }));
    expect(screen.queryByRole("button", { name: "Load more" })).not.toBeInTheDocument();
    const heading = screen.getByRole("heading", { name: "Failed exports" });
    expect(within(expectDefined(heading.parentElement)).getByText("2")).toBeInTheDocument();
  });

  it("keeps loaded rows when the next page fails and retries from Load more", async () => {
    const cursor = {
      createdAt: RECOVERY_JOB.createdAt,
      jobId: RECOVERY_JOB.jobId,
    };
    let nextPageAttempts = 0;
    const recoveryQuery = vi.fn((input: unknown) => {
      if ((input as { cursor?: unknown }).cursor === undefined) {
        return Promise.resolve({ jobs: [RECOVERY_JOB], nextCursor: cursor });
      }
      nextPageAttempts += 1;
      return nextPageAttempts === 1
        ? Promise.reject(new Error("page unavailable"))
        : Promise.resolve({ jobs: [FAILED_JOB], nextCursor: null });
    });
    renderSection(recoveryQuery);

    await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));

    expect(await screen.findByTestId("stale-data-notice")).toBeInTheDocument();
    expect(screen.getByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    await screen.findByTestId(`pdf-recovery-row-${FAILED_JOB.jobId}`);
    expect(screen.getByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`)).toBeInTheDocument();
  });

  it("keeps loaded rows and says how old they are when the post-retry refresh fails", async () => {
    let refreshFails = false;
    const recoveryQuery = vi.fn(() =>
      refreshFails
        ? Promise.reject(new Error("refresh unavailable"))
        : Promise.resolve({ jobs: [RECOVERY_JOB], nextCursor: null }),
    );
    const { captured } = renderSection(recoveryQuery);
    expectDefined(captured["admin.jobs.retryPdfRecovery"]).mutationFn.mockResolvedValue({
      jobId: RECOVERY_JOB.jobId,
      outcome: "retried",
    });

    await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
    refreshFails = true;
    await userEvent.click(
      screen.getByRole("button", {
        name: /Retry PDF export for/,
      }),
    );

    expect(await screen.findByTestId("stale-data-notice")).toBeInTheDocument();
    expect(screen.getByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`)).toBeInTheDocument();
  });

  it("lets a post-retry refresh finish when Load more is pressed during it", async () => {
    const cursor = {
      createdAt: RECOVERY_JOB.createdAt,
      jobId: RECOVERY_JOB.jobId,
    };
    let retried = false;
    const refresh = Promise.withResolvers<unknown>();
    const recoveryQuery = vi.fn((input: unknown) => {
      if ((input as { cursor?: unknown }).cursor !== undefined) {
        return Promise.resolve({ jobs: [FAILED_JOB], nextCursor: null });
      }
      return retried
        ? refresh.promise
        : Promise.resolve({ jobs: [RECOVERY_JOB], nextCursor: cursor });
    });
    const { captured } = renderSection(recoveryQuery);
    expectDefined(captured["admin.jobs.retryPdfRecovery"]).mutationFn.mockResolvedValue({
      jobId: RECOVERY_JOB.jobId,
      outcome: "retried",
    });

    await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
    retried = true;
    await userEvent.click(
      screen.getByRole("button", {
        name: /Retry PDF export for/,
      }),
    );
    await waitForCalls(recoveryQuery, 2);
    await userEvent.click(screen.getByRole("button", { name: "Load more" }));
    refresh.resolve({ jobs: [FAILED_JOB], nextCursor: null });

    // A cancelled refresh would keep the retried row from the stale first page.
    await waitFor(() => {
      expect(screen.queryByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`)).toBeNull();
    });
    expect(screen.getByTestId(`pdf-recovery-row-${FAILED_JOB.jobId}`)).toBeInTheDocument();
  });

  it("surfaces an accessible loading state while the recovery list loads", async () => {
    renderSection("pending");

    const status = await screen.findByTestId("pdf-recovery-loading");
    expect(status).toHaveAttribute("role", "status");
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("aria-label", "Loading PDF export recovery list");
  });

  it("loads the list when the admin repeats a failed load", async () => {
    const recoveryQuery = vi
      .fn<(input: unknown) => Promise<unknown>>(() =>
        Promise.resolve({ jobs: [RECOVERY_JOB], nextCursor: null }),
      )
      .mockRejectedValueOnce(new Error("DB down"));
    renderSection(recoveryQuery);

    await userEvent.click(
      within(await screen.findByRole("alert")).getByRole("button", { name: "Retry" }),
    );

    await screen.findByTestId(`pdf-recovery-row-${RECOVERY_JOB.jobId}`);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows an alert and reports once when the recovery list fails", async () => {
    renderSection(() => Promise.reject(new Error("DB down")));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Failed to load recovery list: Something went wrong. Try again.",
    );
    await waitFor(() => {
      expect(logClientError).toHaveBeenCalledWith(
        "admin.jobs.list_pdf_recovery",
        expect.objectContaining({ message: "DB down" }),
        expect.objectContaining({ procedure: "admin.jobs.listPdfRecovery" }),
      );
    });
  });

  it("renders Russian table headings and actions when the active locale is ru", async () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const { proxy } = createMockTRPC([
      {
        path: ["admin", "jobs", "listPdfRecovery"],
        query: () =>
          Promise.resolve({
            jobs: [RECOVERY_JOB],
            nextCursor: null,
            organizationTimeZone: TIME_ZONE,
          }),
      },
      {
        path: ["admin", "jobs", "retryPdfRecovery"],
        mutation: true,
      },
    ]);
    render(
      <I18nProvider initialLocale="ru">
        <QueryClientProvider client={qc}>
          <TRPCProxyContext.Provider value={proxy}>
            <PdfRecoverySection />
          </TRPCProxyContext.Provider>
        </QueryClientProvider>
      </I18nProvider>,
    );

    expect(await screen.findByText("Требуется восстановление")).toBeInTheDocument();
    expect(screen.getByText("Неудачные выгрузки")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Повторить выгрузку PDF/ })).toHaveTextContent(
      "Повторить",
    );
    expect(screen.getByRole("link", { name: "Выгрузки создаются из отчёта" })).toHaveAttribute(
      "href",
      "/reports",
    );
  });
});
