// @vitest-environment jsdom
//
// A PDF requested before a reload keeps its own language: the link is offered
// only while the interface speaks the language the PDF was rendered in.

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { pdfExportJobSchema } from "@weeklyreport/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";
import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../test-utils/mock-trpc";
import { ExportPdfButton } from "./export-pdf-button";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const REPORT_ID = "11111111-1111-4111-8111-111111111111";
const JOB_ID = "22222222-2222-4222-8222-222222222222";
const STORAGE_KEY = `weeklyreport:pdf-export:active:${REPORT_ID}`;
const COMPLETED = pdfExportJobSchema.parse({
  jobId: JOB_ID,
  reportId: REPORT_ID,
  status: "completed",
  generation: 1,
  artifactUrl: `/pdfs/${JOB_ID}.pdf`,
  requestedAt: new Date("2026-04-14T00:00:00Z"),
  completedAt: new Date("2026-04-14T00:00:02Z"),
  checksum: null,
  templateVersion: "1",
});

async function reloadInRussian(stored: string): Promise<void> {
  window.sessionStorage.setItem(STORAGE_KEY, stored);
  const { proxy } = createMockTRPC([
    { path: ["pdfExport", "request"], mutation: true },
    { path: ["pdfExport", "status"], query: COMPLETED },
  ]);
  render(
    <I18nProvider initialLocale="ru">
      <QueryClientProvider client={new QueryClient()}>
        <TRPCProxyContext.Provider value={proxy}>
          <ExportPdfButton reportId={REPORT_ID} periodStatus="published" />
        </TRPCProxyContext.Provider>
      </QueryClientProvider>
    </I18nProvider>,
  );
  await waitFor(() => {
    expect(window.sessionStorage.getItem(STORAGE_KEY)).toBeNull();
  });
}

describe("ExportPdfButton after a reload", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("offers the link when the PDF is in the interface language", async () => {
    await reloadInRussian(`ru:${JOB_ID}`);
    expect(await screen.findByRole("link", { name: "Скачать PDF" })).toBeVisible();
  });

  it.each([
    ["in the other language", `en:${JOB_ID}`],
    ["in an unknown language", JOB_ID],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("hides the link when the PDF is %s", async (_case, stored) => {
    await reloadInRussian(stored);
    expect(screen.queryByRole("link", { name: "Скачать PDF" })).toBeNull();
  });
});
