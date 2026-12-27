// @vitest-environment jsdom
//
// ExportPdfButton: current-page PDF delivery and retryable error recovery.

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type PdfExportJob, pdfExportJobSchema } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider, useSetAppLocale } from "../../../i18n/provider";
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
import { pdfExportRefetchInterval } from "./pdf-export-job/use-pdf-export-job";

const REPORT_ID = "11111111-1111-4111-8111-111111111111";
const SECOND_REPORT_ID = "33333333-3333-4333-8333-333333333333";
const JOB_ID = "22222222-2222-4222-8222-222222222222";
const ARTIFACT_URL = `/pdfs/${JOB_ID}.pdf`;
const DISABLED_REASON = "Publish or re-publish the report to export PDF.";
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

describe("pdfExportRefetchInterval", () => {
  it.each([
    [undefined, STATUS_POLL_INTERVAL_MS],
    ["queued", STATUS_POLL_INTERVAL_MS],
    ["processing", STATUS_POLL_INTERVAL_MS],
    ["completed", false],
    ["failed", false],
    ["recovery_required", false],
  ] as const)("maps %s to %s", (status, expected) => {
    expect(pdfExportRefetchInterval(status)).toBe(expected);
  });
});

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

  it("stays disabled while the report is open", () => {
    renderButton({ statusQuery: COMPLETED_STATUS, periodStatus: "open" });

    const button = screen.getByRole("button", { name: "Export PDF" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-describedby", `${REPORT_ID}-export-pdf-disabled-reason`);
    expect(button).toHaveAccessibleDescription(DISABLED_REASON);
    expect(screen.getByText(DISABLED_REASON)).toHaveClass("sr-only");
  });

  it("shows a visible label and the short reason while export is unavailable", () => {
    renderButton({ statusQuery: COMPLETED_STATUS, periodStatus: "open" });

    const button = screen.getByRole("button", { name: "Export PDF" });
    expect(button).toHaveTextContent("Export PDF");
    expect(within(button).getByText("Export PDF")).toHaveClass("lg:sr-only");
    const caption = screen.getByTestId("export-pdf-disabled-caption");
    expect(caption).toHaveTextContent("Available after publish");
    expect(caption).toHaveClass("lg:hidden");
    expect(caption.parentElement).toHaveClass("flex", "flex-wrap", "gap-2");
    expect(caption.parentElement).toContainElement(button);
  });

  it("drops the reason caption once the report is published", () => {
    renderButton({ statusQuery: COMPLETED_STATUS, periodStatus: "published" });

    expect(screen.getByRole("button", { name: "Export PDF" })).toHaveTextContent("Export PDF");
    expect(screen.queryByTestId("export-pdf-disabled-caption")).not.toBeInTheDocument();
  });

  it("stays disabled while the report is reopened", () => {
    renderButton({ statusQuery: COMPLETED_STATUS, periodStatus: "reopened" });

    expect(screen.getByRole("button", { name: "Export PDF" })).toBeDisabled();
    expect(screen.getByText(DISABLED_REASON)).toHaveClass("sr-only");
  });

  it("reveals the exact prerequisite on pointer hover without enabling export", async () => {
    const user = userEvent.setup();
    const { captured } = renderButton({
      statusQuery: COMPLETED_STATUS,
      periodStatus: "open",
    });
    const trigger = screen.getByTestId("export-pdf-disabled-trigger");
    const button = screen.getByRole("button", { name: "Export PDF" });

    expect(trigger).toHaveAttribute("tabindex", "0");
    expect(trigger).toHaveAttribute("role", "group");
    expect(trigger).not.toHaveAttribute("role", "button");
    expect(trigger).toHaveAccessibleName("Export PDF unavailable");
    expect(trigger).toHaveAccessibleDescription(DISABLED_REASON);
    const reason = screen.getByText(DISABLED_REASON);
    expect(trigger).toHaveAttribute("aria-describedby", reason.id);
    expect(button).toBeDisabled();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();

    await user.hover(trigger);

    const tooltip = await screen.findByRole("tooltip", {
      name: DISABLED_REASON,
    });
    expect(tooltip).toBeVisible();
    expect(trigger).toHaveAccessibleDescription(DISABLED_REASON);
    expect(trigger).toHaveAttribute("aria-describedby", tooltip.id);
    expect(button).toBeDisabled();
    expect(expectDefined(captured["pdfExport.request"]).mutationFn).not.toHaveBeenCalled();

    await user.unhover(trigger);
    // Leave both surfaces and the area that permits travel into the tooltip.
    await user.pointer({
      target: document.body,
      coords: { clientX: 1000, clientY: 1000 },
    });
    await waitFor(() => {
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });
    expect(trigger).toHaveAccessibleDescription(DISABLED_REASON);
    expect(trigger).toHaveAttribute("aria-describedby", reason.id);
  });

  it("reveals the exact prerequisite on keyboard focus without activation", async () => {
    const user = userEvent.setup();
    const { captured } = renderButton({
      statusQuery: COMPLETED_STATUS,
      periodStatus: "reopened",
    });
    const trigger = screen.getByTestId("export-pdf-disabled-trigger");
    const button = screen.getByRole("button", { name: "Export PDF" });
    const reason = screen.getByText(DISABLED_REASON);

    expect(trigger).toHaveAccessibleDescription(DISABLED_REASON);
    expect(trigger).toHaveAttribute("aria-describedby", reason.id);

    await user.tab();

    expect(trigger).toHaveFocus();
    const tooltip = await screen.findByRole("tooltip", {
      name: DISABLED_REASON,
    });
    expect(tooltip).toBeVisible();
    expect(trigger).toHaveAccessibleDescription(DISABLED_REASON);
    expect(trigger).toHaveAttribute("aria-describedby", tooltip.id);
    expect(button).toBeDisabled();

    await user.keyboard("{Enter}");

    expect(trigger).toHaveFocus();
    expect(trigger).toHaveAccessibleDescription(DISABLED_REASON);
    expect(button).toBeDisabled();
    expect(expectDefined(captured["pdfExport.request"]).mutationFn).not.toHaveBeenCalled();

    act(() => {
      trigger.blur();
    });
    await waitFor(() => {
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    });
    expect(trigger).toHaveAccessibleDescription(DISABLED_REASON);
    expect(trigger).toHaveAttribute("aria-describedby", reason.id);
  });

  it("keeps the disabled tooltip trigger geometry neutral and non-button", () => {
    renderButton({ statusQuery: COMPLETED_STATUS, periodStatus: "open" });

    const trigger = screen.getByTestId("export-pdf-disabled-trigger");
    expect(trigger).toHaveClass("inline-flex", "shrink-0");
    expect(trigger).not.toHaveClass("h-[var(--toolbar-control-h)]");
    expect(trigger).not.toHaveClass("w-[var(--toolbar-control-h)]");
    expect(trigger).not.toHaveAttribute("role", "button");
    expect(trigger).not.toHaveAttribute("aria-disabled");
  });

  it("does not open a browser tab when starting an export", async () => {
    const openMock = vi.fn();
    vi.stubGlobal("open", openMock);

    const { captured } = renderButton({ statusQuery: COMPLETED_STATUS });
    const mutationFn = expectDefined(captured["pdfExport.request"]).mutationFn;
    mutationFn.mockResolvedValue({ jobId: JOB_ID });

    await userEvent.click(screen.getByRole("button", { name: "Export PDF" }));

    expect(openMock).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(mutationFn).toHaveBeenCalledTimes(1);
    });
  });

  it("keeps a request error retryable without opening a tab", async () => {
    const openMock = vi.fn();
    vi.stubGlobal("open", openMock);

    const { captured } = renderButton({ statusQuery: COMPLETED_STATUS });
    const mutationFn = expectDefined(captured["pdfExport.request"]).mutationFn;
    mutationFn.mockRejectedValueOnce(new Error("request failed"));

    const button = screen.getByRole("button", { name: "Export PDF" });
    await userEvent.click(button);

    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith("Failed to start PDF export");
      expect(button).not.toBeDisabled();
    });
    expect(screen.getByRole("alert")).toHaveTextContent("Failed to start PDF export");
    expect(openMock).not.toHaveBeenCalled();
  });

  it("keeps the completed artifact fallback after a subsequent request fails", async () => {
    const { captured } = renderButton({ statusQuery: COMPLETED_STATUS });
    const requestMutation = expectDefined(captured["pdfExport.request"]).mutationFn;
    requestMutation
      .mockResolvedValueOnce({ jobId: JOB_ID })
      .mockRejectedValueOnce(new Error("request failed"));

    const button = screen.getByRole("button", { name: "Export PDF" });
    await userEvent.click(button);
    expect(await screen.findByRole("link", { name: "Download PDF" })).toHaveAttribute(
      "href",
      ARTIFACT_URL,
    );
    await waitFor(() => {
      expect(button).not.toBeDisabled();
    });

    await userEvent.click(button);
    await waitFor(() => {
      expect(toastError).toHaveBeenCalledWith("Failed to start PDF export");
      expect(button).not.toBeDisabled();
    });
    expect(screen.getByRole("link", { name: "Download PDF" })).toHaveAttribute(
      "href",
      ARTIFACT_URL,
    );
    expect(anchorClick).toHaveBeenCalledTimes(1);
  });

  it("attempts one attachment download and keeps a fallback link with the same URL", async () => {
    const openMock = vi.fn();
    vi.stubGlobal("open", openMock);
    const { captured } = renderButton({ statusQuery: COMPLETED_STATUS });
    expectDefined(captured["pdfExport.request"]).mutationFn.mockResolvedValue({
      jobId: JOB_ID,
    });

    await userEvent.click(screen.getByRole("button", { name: "Export PDF" }));

    const link = await screen.findByRole("link", { name: "Download PDF" });
    expect(link).toHaveAttribute("href", ARTIFACT_URL);
    expect(link).toHaveAttribute("download");
    const fallbackHref = expectDefined(link.getAttribute("href"));
    const resolvedHref = new URL(fallbackHref, window.location.origin);
    expect(resolvedHref.origin).toBe(window.location.origin);
    expect(resolvedHref.pathname).toBe(`/pdfs/${JOB_ID}.pdf`);
    expect(link).toHaveClass("max-md:min-h-[var(--touch-target-min)]", "focus-visible:ring-2");
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(openMock).not.toHaveBeenCalled();
    expect(toastSuccess).toHaveBeenCalledTimes(1);
    expect(toastSuccess).toHaveBeenCalledWith("PDF ready");
  });

  it("resumes an active job after remount and clears its tab-scoped identity on completion", async () => {
    const first = renderButton({ statusQuery: "pending" });
    expectDefined(first.captured["pdfExport.request"]).mutationFn.mockResolvedValue({
      jobId: JOB_ID,
    });

    await userEvent.click(screen.getByRole("button", { name: "Export PDF" }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Export PDF" })).toHaveAttribute(
        "aria-busy",
        "true",
      );
    });
    expect(screen.getByRole("status")).toHaveTextContent("Preparing PDF…");
    expect(window.sessionStorage).toHaveLength(1);
    expect(window.sessionStorage.key(0)).toContain(REPORT_ID);
    expect(window.sessionStorage.getItem(expectDefined(window.sessionStorage.key(0)))).toBe(
      `en:${JOB_ID}`,
    );

    first.unmount();
    renderButton({ statusQuery: COMPLETED_STATUS });

    expect(await screen.findByRole("link", { name: "Download PDF" })).toHaveAttribute(
      "href",
      ARTIFACT_URL,
    );
    expect(anchorClick).toHaveBeenCalledTimes(1);
    expect(window.sessionStorage).toHaveLength(0);
  });

  it("clears the previous report's fallback link when the report id changes", async () => {
    const { captured, rerender } = renderButton({
      statusQuery: COMPLETED_STATUS,
    });
    expectDefined(captured["pdfExport.request"]).mutationFn.mockResolvedValue({
      jobId: JOB_ID,
    });

    await userEvent.click(screen.getByRole("button", { name: "Export PDF" }));
    expect(await screen.findByRole("link", { name: "Download PDF" })).toHaveAttribute(
      "href",
      ARTIFACT_URL,
    );

    rerender(<ExportPdfButton reportId={SECOND_REPORT_ID} periodStatus="published" />);

    await waitFor(() => {
      expect(screen.queryByRole("link", { name: "Download PDF" })).toBeNull();
    });
  });

  it("renders Russian button and disabled reason when the active locale is ru", () => {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const { proxy } = createMockTRPC([
      { path: ["pdfExport", "request"], mutation: true },
      { path: ["pdfExport", "status"], query: () => COMPLETED_STATUS },
    ]);
    render(
      <I18nProvider initialLocale="ru">
        <QueryClientProvider client={qc}>
          <TRPCProxyContext.Provider value={proxy}>
            <ExportPdfButton reportId={REPORT_ID} periodStatus="open" />
          </TRPCProxyContext.Provider>
        </QueryClientProvider>
      </I18nProvider>,
    );

    const button = screen.getByRole("button", { name: "Выгрузить PDF" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(
      "Опубликуйте отчёт или опубликуйте его повторно, чтобы выгрузить PDF.",
    );
    expect(screen.getByTestId("export-pdf-disabled-caption")).toHaveTextContent(
      "Доступно после публикации",
    );
  });

  it("sends the active UI locale and clears the fallback link on locale switch", async () => {
    const qc = makeQueryClient();
    const { proxy, captured } = createMockTRPC([
      { path: ["pdfExport", "request"], mutation: true },
      { path: ["pdfExport", "status"], query: COMPLETED_STATUS },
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
    expectDefined(captured["pdfExport.request"]).mutationFn.mockResolvedValue({
      jobId: JOB_ID,
    });

    function LocaleToggle() {
      const setLocale = useSetAppLocale();
      return (
        <button
          type="button"
          onClick={() => {
            setLocale("en");
          }}
        >
          Switch to EN
        </button>
      );
    }

    render(
      <I18nProvider initialLocale="ru">
        <QueryClientProvider client={qc}>
          <TRPCProxyContext.Provider value={proxy}>
            <LocaleToggle />
            <ExportPdfButton reportId={REPORT_ID} periodStatus="published" />
          </TRPCProxyContext.Provider>
        </QueryClientProvider>
      </I18nProvider>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Выгрузить PDF" }));
    expect(expectDefined(captured["pdfExport.request"]).calls).toEqual([
      { reportId: REPORT_ID, locale: "ru" },
    ]);
    expect(await screen.findByRole("link", { name: "Скачать PDF" })).toHaveAttribute(
      "href",
      ARTIFACT_URL,
    );

    await userEvent.click(screen.getByRole("button", { name: "Switch to EN" }));

    await waitFor(() => {
      expect(screen.queryByRole("link", { name: "Download PDF" })).toBeNull();
      expect(screen.queryByRole("link", { name: "Скачать PDF" })).toBeNull();
    });

    await userEvent.click(screen.getByRole("button", { name: "Export PDF" }));
    expect(expectDefined(captured["pdfExport.request"]).calls).toEqual([
      { reportId: REPORT_ID, locale: "ru" },
      { reportId: REPORT_ID, locale: "en" },
    ]);
  });
});
