// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type PdfExportJob, pdfExportJobSchema } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { I18nProvider, useSetAppLocale } from "../../../i18n/provider";
import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../test-utils/mock-trpc";
import { ExportPdfButton } from "./export-pdf-button";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const REPORT_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_REPORT_ID = "33333333-3333-4333-8333-333333333333";
const JOB_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_JOB_ID = "44444444-4444-4444-8444-444444444444";
const RECOVERY_JOB = pdfExportJobSchema.parse({
  jobId: JOB_ID,
  reportId: REPORT_ID,
  status: "recovery_required",
  generation: 3,
  artifactUrl: null,
  requestedAt: new Date("2026-04-14T00:00:00Z"),
  completedAt: null,
  checksum: null,
  templateVersion: "1",
});

function LocaleToggle() {
  const setLocale = useSetAppLocale();
  return (
    <button
      type="button"
      onClick={() => {
        setLocale("ru");
      }}
    >
      Switch language
    </button>
  );
}

function renderButton(
  canRecover: boolean,
  status: PdfExportJob | ((input: unknown) => PdfExportJob) = RECOVERY_JOB,
) {
  const { proxy, captured } = createMockTRPC([
    { path: ["pdfExport", "request"], mutation: true },
    {
      path: ["pdfExport", "status"],
      queryByInput: (input) => (typeof status === "function" ? status(input) : status),
    },
    { path: ["admin", "jobs", "retryPdfRecovery"], mutation: true },
  ]);
  const statusProcedure = proxy.pdfExport.status;
  const baseQueryOptions = statusProcedure.queryOptions;
  Object.defineProperty(statusProcedure, "queryOptions", {
    configurable: true,
    value: (
      input: Parameters<typeof baseQueryOptions>[0],
      options?: Parameters<typeof baseQueryOptions>[1],
    ) => ({ ...baseQueryOptions(input), ...options }),
  });
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <I18nProvider initialLocale="en">
        <QueryClientProvider client={qc}>
          <TRPCProxyContext.Provider value={proxy}>
            <LocaleToggle />
            {children}
          </TRPCProxyContext.Provider>
        </QueryClientProvider>
      </I18nProvider>
    );
  }
  const request = expectDefined(captured["pdfExport.request"]);
  request.mutationFn.mockResolvedValue({ jobId: JOB_ID });
  const retry = expectDefined(captured["admin.jobs.retryPdfRecovery"]);
  return {
    request,
    retry,
    ...render(
      <ExportPdfButton reportId={REPORT_ID} periodStatus="published" canRecover={canRecover} />,
      { wrapper: Wrapper },
    ),
  };
}

async function start() {
  await userEvent.click(screen.getByRole("button", { name: "Export PDF" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Recovery required");
}

beforeEach(() => {
  window.sessionStorage.clear();
});
afterEach(() => {
  window.sessionStorage.clear();
});

it("shows recovery without a forbidden link or privileged mutation for a viewer", async () => {
  const { request, retry } = renderButton(false);
  await start();
  expect(screen.queryByRole("link", { name: "Open PDF exports" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Retry PDF" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Export PDF" })).toBeEnabled();
  expect(retry.mutationFn).not.toHaveBeenCalled();
  expect(request.mutationFn).toHaveBeenCalledTimes(1);
});

it("recovers a legacy restored job with observed generation and no new export", async () => {
  window.sessionStorage.setItem(`weeklyreport:pdf-export:active:${REPORT_ID}`, JOB_ID);
  const { request, retry } = renderButton(true);
  retry.mutationFn.mockResolvedValue({ jobId: JOB_ID, outcome: "retried" });
  expect(await screen.findByRole("alert")).toHaveTextContent("Recovery required");
  await userEvent.click(screen.getByRole("button", { name: "Retry PDF" }));
  await waitFor(() => {
    expect(retry.calls).toEqual([{ jobId: JOB_ID, expectedGeneration: 3 }]);
  });
  expect(request.mutationFn).not.toHaveBeenCalled();
  expect(window.sessionStorage).toHaveLength(0);
});

it("retries the exact head generation once, in place, while pending", async () => {
  const { request, retry } = renderButton(true);
  const pending = Promise.withResolvers<{ jobId: string; outcome: "retried" }>();
  retry.mutationFn.mockImplementationOnce(() => pending.promise);
  await start();
  const retryButton = await screen.findByRole("button", { name: "Retry PDF" });
  await userEvent.dblClick(retryButton);
  expect(retry.calls).toEqual([{ jobId: JOB_ID, expectedGeneration: 3 }]);
  expect(request.mutationFn).toHaveBeenCalledTimes(1);
  expect(retryButton).toHaveAttribute("aria-busy", "true");
  await act(async () => {
    pending.resolve({ jobId: JOB_ID, outcome: "retried" });
    await Promise.resolve();
  });
  await waitFor(() => {
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export PDF" })).toBeEnabled();
  });
  expect(screen.queryByRole("link", { name: "Open PDF exports" })).not.toBeInTheDocument();
  expect(window.sessionStorage).toHaveLength(0);
});

it("leaves an ineligible recovery visibly retryable rather than reporting success", async () => {
  const { retry } = renderButton(true);
  retry.mutationFn.mockResolvedValue({ jobId: JOB_ID, outcome: "ineligible" });
  await start();
  await userEvent.click(await screen.findByRole("button", { name: "Retry PDF" }));
  expect(await screen.findByText("This export is no longer eligible for retry.")).toBeVisible();
  expect(screen.getByRole("button", { name: "Retry PDF" })).toBeEnabled();
});

it("does not carry the previous report's retry identity to another report or back", async () => {
  const { retry, rerender } = renderButton(true);
  await start();
  await screen.findByRole("button", { name: "Retry PDF" });
  rerender(<ExportPdfButton reportId={OTHER_REPORT_ID} periodStatus="published" canRecover />);
  expect(screen.queryByRole("button", { name: "Retry PDF" })).not.toBeInTheDocument();
  rerender(<ExportPdfButton reportId={REPORT_ID} periodStatus="published" canRecover />);
  expect(screen.queryByRole("button", { name: "Retry PDF" })).not.toBeInTheDocument();
  expect(retry.mutationFn).not.toHaveBeenCalled();
});

it("does not clear a newer report failure when the earlier retry settles late", async () => {
  const otherJob = pdfExportJobSchema.parse({
    ...RECOVERY_JOB,
    jobId: OTHER_JOB_ID,
    reportId: OTHER_REPORT_ID,
    generation: 4,
  });
  const { request, retry, rerender } = renderButton(true, (input) => {
    return (input as { jobId: string }).jobId === OTHER_JOB_ID ? otherJob : RECOVERY_JOB;
  });
  const pending = Promise.withResolvers<{ jobId: string; outcome: "retried" }>();
  retry.mutationFn.mockImplementationOnce(() => pending.promise);
  await start();
  await userEvent.click(await screen.findByRole("button", { name: "Retry PDF" }));
  rerender(<ExportPdfButton reportId={OTHER_REPORT_ID} periodStatus="published" canRecover />);
  request.mutationFn.mockResolvedValue({ jobId: OTHER_JOB_ID });
  await start();
  await screen.findByRole("button", { name: "Retry PDF" });
  await act(async () => {
    pending.resolve({ jobId: JOB_ID, outcome: "retried" });
    await Promise.resolve();
  });
  expect(screen.getByRole("alert")).toHaveTextContent("Recovery required");
  retry.mutationFn.mockResolvedValue({ jobId: OTHER_JOB_ID, outcome: "retried" });
  await userEvent.click(screen.getByRole("button", { name: "Retry PDF" }));
  await waitFor(() => {
    expect(retry.calls).toEqual([
      { jobId: JOB_ID, expectedGeneration: 3 },
      { jobId: OTHER_JOB_ID, expectedGeneration: 4 },
    ]);
  });
});

it("does not offer a retry in the new language for an old-language terminal job", async () => {
  const { retry } = renderButton(true);
  await start();
  await screen.findByRole("button", { name: "Retry PDF" });
  await userEvent.click(screen.getByRole("button", { name: "Switch language" }));
  expect(screen.getByRole("button", { name: "Выгрузить PDF" })).toBeEnabled();
  expect(screen.queryByRole("button", { name: "Повторить PDF" })).not.toBeInTheDocument();
  expect(retry.mutationFn).not.toHaveBeenCalled();
});

it("does not offer recovery while the current report is reopened", async () => {
  const { retry, rerender } = renderButton(true);
  await start();
  await screen.findByRole("button", { name: "Retry PDF" });
  rerender(<ExportPdfButton reportId={REPORT_ID} periodStatus="reopened" canRecover />);
  expect(screen.queryByRole("button", { name: "Retry PDF" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Export PDF" })).toBeDisabled();
  expect(retry.mutationFn).not.toHaveBeenCalled();
});

it("does not show a previous ordinary start failure on another report or locale", async () => {
  const { request, rerender } = renderButton(false);
  request.mutationFn.mockRejectedValue(new Error("synthetic failure"));
  await userEvent.click(screen.getByRole("button", { name: "Export PDF" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Failed to start PDF export");
  rerender(<ExportPdfButton reportId={OTHER_REPORT_ID} periodStatus="published" />);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Export PDF" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Failed to start PDF export");
  await userEvent.click(screen.getByRole("button", { name: "Switch language" }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("uses the observed generation for an ordinary durable failure too", async () => {
  const { retry } = renderButton(true, { ...RECOVERY_JOB, status: "failed" });
  retry.mutationFn.mockResolvedValue({ jobId: JOB_ID, outcome: "retried" });
  await userEvent.click(screen.getByRole("button", { name: "Export PDF" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("PDF export failed");
  await userEvent.click(await screen.findByRole("button", { name: "Retry PDF" }));
  await waitFor(() => {
    expect(retry.calls).toEqual([{ jobId: JOB_ID, expectedGeneration: 3 }]);
  });
});
