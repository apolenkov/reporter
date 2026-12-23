// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import type { OrganizationPublic, Role } from "@weeklyreport/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { PrintRouteContext } from "../../../features/pdf-export/server";

const redirectMock = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
);
const getPrintRouteContextMock = vi.hoisted(() => vi.fn<() => Promise<PrintRouteContext>>());
const getPdfExportRenderMock = vi.hoisted(() =>
  vi.fn<(jobId: string, reportId: string) => Promise<unknown>>(),
);
const getOrgPublicMock = vi.hoisted(() => vi.fn<() => Promise<OrganizationPublic>>());

const getLocaleMock = vi.hoisted(() => vi.fn<() => Promise<string>>(() => Promise.resolve("en")));

const ORGANIZATION: OrganizationPublic = {
  shortName: "ENG",
  fullName: "Platform Engineering",
};

vi.mock("next/navigation", () => ({
  redirect: redirectMock,
}));
vi.mock("next-intl/server", () => ({
  getLocale: getLocaleMock,
}));
vi.mock("../../../features/pdf-export/server", () => ({
  getPrintRouteContext: getPrintRouteContextMock,
  getPdfExportRender: getPdfExportRenderMock,
}));
vi.mock("../../../shared/server/organization/get-org-public", () => ({
  getOrgPublic: getOrgPublicMock,
}));
vi.mock("./print-report-sections/print-report-template", () => ({
  PrintReportTemplate: ({
    data,
    locale,
    organizationName,
  }: {
    readonly data: unknown;
    readonly locale?: string;
    readonly organizationName?: string;
  }) => (
    <div
      data-testid="print-report-template"
      data-locale={locale}
      data-organization={organizationName}
    >
      {JSON.stringify(data)}
    </div>
  ),
}));

import PrintReportPage from "./page";

const REPORT_ID = "report-123";

beforeEach(() => {
  getOrgPublicMock.mockReset();
  getOrgPublicMock.mockResolvedValue(ORGANIZATION);
});

function session(role: Role): NonNullable<PrintRouteContext["session"]> {
  return {
    userId: "user-123",
    email: `${role}@example.test`,
    name: `${role} user`,
    role,
    activeReportId: null,
    activeReportSectionId: null,
  };
}

function renderPage() {
  return PrintReportPage({
    params: Promise.resolve({ reportId: REPORT_ID }),
    searchParams: Promise.resolve({ jobId: "job-123" }),
  });
}

describe("PrintReportPage server gate", () => {
  it("renders only for a PDF worker bound to the requested report", async () => {
    getPrintRouteContextMock.mockResolvedValue({
      session: session("head"),
      isPdfExport: true,
      pdfReportId: REPORT_ID,
      pdfJobId: "job-123",
    });
    getPdfExportRenderMock.mockResolvedValue({ reportId: REPORT_ID });

    render(await renderPage());

    expect(getPdfExportRenderMock).toHaveBeenCalledWith("job-123", REPORT_ID);
    expect(screen.getByTestId("print-report-template")).toHaveTextContent(REPORT_ID);
    expect(screen.getByTestId("print-report-template")).toHaveAttribute(
      "data-organization",
      "Platform Engineering",
    );
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("keeps the generic print title while settings return only the placeholder identity", async () => {
    getPrintRouteContextMock.mockResolvedValue({
      session: session("head"),
      isPdfExport: true,
      pdfReportId: REPORT_ID,
      pdfJobId: "job-123",
    });
    getPdfExportRenderMock.mockResolvedValue({ reportId: REPORT_ID });
    getOrgPublicMock.mockResolvedValue({ shortName: "ORG", fullName: "Organization" });

    render(await renderPage());

    expect(screen.getByTestId("print-report-template")).not.toHaveAttribute("data-organization");
  });

  it("renders the error shell when the render read fails closed", async () => {
    getPrintRouteContextMock.mockResolvedValue({
      session: session("head"),
      isPdfExport: true,
      pdfReportId: REPORT_ID,
      pdfJobId: "job-123",
    });
    getPdfExportRenderMock.mockResolvedValue(null);

    const { container } = render(await renderPage());

    expect(container.querySelector('[data-print-state="error"]')).not.toBeNull();
    expect(redirectMock).not.toHaveBeenCalled();
  });

  it("redirects a worker token bound to another report", async () => {
    getPrintRouteContextMock.mockResolvedValue({
      session: session("head"),
      isPdfExport: true,
      pdfReportId: "other-report",
      pdfJobId: "job-123",
    });

    await expect(renderPage()).rejects.toThrow(`NEXT_REDIRECT:/head/report/${REPORT_ID}`);
  });

  it("rejects a worker token bound to another export job", async () => {
    getPrintRouteContextMock.mockResolvedValue({
      session: session("head"),
      isPdfExport: true,
      pdfReportId: REPORT_ID,
      pdfJobId: "different-job",
    });

    await expect(renderPage()).rejects.toThrow(`NEXT_REDIRECT:/head/report/${REPORT_ID}`);
  });

  it("rejects a worker request without a job id", async () => {
    getPrintRouteContextMock.mockResolvedValue({
      session: session("head"),
      isPdfExport: true,
      pdfReportId: REPORT_ID,
      pdfJobId: "job-123",
    });

    await expect(
      PrintReportPage({
        params: Promise.resolve({ reportId: REPORT_ID }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow(`NEXT_REDIRECT:/head/report/${REPORT_ID}`);
  });

  it("treats repeated worker jobId as absent without reading the export", async () => {
    getPrintRouteContextMock.mockResolvedValue({
      session: session("head"),
      isPdfExport: true,
      pdfReportId: REPORT_ID,
      pdfJobId: "job-123",
    });
    await expect(
      PrintReportPage({
        params: Promise.resolve({ reportId: REPORT_ID }),
        searchParams: Promise.resolve({ jobId: ["job-123", "job-456"] }),
      }),
    ).rejects.toThrow(`NEXT_REDIRECT:/head/report/${REPORT_ID}`);
    expect(getPdfExportRenderMock).not.toHaveBeenCalled();
  });

  it.each([
    ["head", `/head/report/${REPORT_ID}`],
    ["admin", `/head/report/${REPORT_ID}`],
    ["viewer", `/reports/${REPORT_ID}`],
    ["lead", "/reporter/report"],
  ] as const)("redirects an authenticated %s to %s", async (role, target) => {
    getPrintRouteContextMock.mockResolvedValue({
      session: session(role),
      isPdfExport: false,
      pdfReportId: null,
      pdfJobId: null,
    });

    await expect(renderPage()).rejects.toThrow(`NEXT_REDIRECT:${target}`);
  });

  it("redirects an unauthenticated request to login with its return path", async () => {
    getPrintRouteContextMock.mockResolvedValue({
      session: null,
      isPdfExport: false,
      pdfReportId: null,
      pdfJobId: null,
    });

    const returnPath = encodeURIComponent(`/print/${REPORT_ID}`);
    await expect(renderPage()).rejects.toThrow(`NEXT_REDIRECT:/?next=${returnPath}`);
  });

  it("renders Russian error copy and forwards ru locale to the print template", async () => {
    getLocaleMock.mockResolvedValue("ru");
    getPrintRouteContextMock.mockResolvedValue({
      session: session("head"),
      isPdfExport: true,
      pdfReportId: REPORT_ID,
      pdfJobId: "job-123",
    });
    getPdfExportRenderMock.mockResolvedValue(null);

    const { rerender } = render(await renderPage());
    expect(screen.getByText("Не удалось сформировать отчёт")).toBeInTheDocument();

    getPdfExportRenderMock.mockResolvedValue({ reportId: REPORT_ID });
    rerender(await renderPage());
    expect(screen.getByTestId("print-report-template")).toHaveAttribute("data-locale", "ru");
    getLocaleMock.mockResolvedValue("en");
  });
});
