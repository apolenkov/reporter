// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { PdfRecoveryJob } from "@weeklyreport/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../test-utils/mock-trpc";
import { PdfRecoverySection } from "./pdf-recovery-section";

const OLD_JOB: PdfRecoveryJob = {
  jobId: "de305d54-75b4-431b-adb2-eb6b9e546014",
  reportId: "7c9e6679-7425-40de-944b-e07fc1f90ae7",
  reportPeriodStart: new Date("2024-12-23T00:00:00.000Z"),
  reportPeriodEnd: new Date("2024-12-29T00:00:00.000Z"),
  generation: 2,
  requestedBy: "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
  requesterName: "Head User",
  status: "recovery_required",
  createdAt: new Date("2024-12-31T22:30:00.000Z"),
};

const { copyToClipboard } = vi.hoisted(() => ({
  copyToClipboard: vi.fn<(_: string) => Promise<boolean>>(() => Promise.resolve(true)),
}));
vi.mock("../../../shared/lib/runtime/clipboard", () => ({ copyToClipboard }));

function renderSection() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const { proxy } = createMockTRPC([
    {
      path: ["admin", "jobs", "listPdfRecovery"],
      query: () =>
        Promise.resolve({
          jobs: [OLD_JOB],
          nextCursor: null,
          organizationTimeZone: "Europe/Moscow",
        }),
    },
    { path: ["admin", "jobs", "retryPdfRecovery"], mutation: true },
  ]);
  return render(
    <QueryClientProvider client={qc}>
      <TRPCProxyContext.Provider value={proxy}>
        <PdfRecoverySection />
      </TRPCProxyContext.Provider>
    </QueryClientProvider>,
  );
}

describe("PdfRecoverySection organization time", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("shows the creation moment on the organization clock with the year when older", async () => {
    vi.stubEnv("TZ", "America/New_York");
    renderSection();

    const row = await screen.findByTestId(`pdf-recovery-row-${OLD_JOB.jobId}`);
    expect(within(row).getByText(/Wed, Jan 1, 2025, 1:30\s+AM MSK/)).toBeInTheDocument();
  });

  it("gives the creation moment in the details as ISO, not in the browser's zone", async () => {
    vi.stubEnv("TZ", "America/New_York");
    renderSection();

    const row = await screen.findByTestId(`pdf-recovery-row-${OLD_JOB.jobId}`);
    fireEvent.click(within(row).getByRole("button", { name: "Details: show" }));

    expect(
      screen.getByText(/^Wed, Jan 1, 2025, 1:30\s+AM MSK \(2024-12-31T22:30:00\.000Z\)$/u),
    ).toBeInTheDocument();
  });

  it("keeps the job id out of the row and copies it from the details", async () => {
    renderSection();

    const row = await screen.findByTestId(`pdf-recovery-row-${OLD_JOB.jobId}`);
    expect(row.textContent).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/u);
    fireEvent.click(within(row).getByRole("button", { name: "Details: show" }));
    fireEvent.click(screen.getByRole("button", { name: `Copy job id ${OLD_JOB.jobId}` }));

    expect(await screen.findByRole("button", { name: /^Copied: job id/u })).toBeVisible();
    expect(copyToClipboard).toHaveBeenCalledWith(OLD_JOB.jobId);
  });
});
