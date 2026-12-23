// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type {
  MyHistoryEntry,
  RecordOmissionSummary,
  ReportSectionReadModel,
} from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionContext, type SessionState } from "../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../test-utils/mock-trpc";
import {
  makeReportSectionFixture,
  type ReportSectionFixture,
} from "../../../test-utils/report-section-fixtures";
import type { KanbanItem } from "../../report-sections";
import { LeadSlidesClient } from "./lead-slides-client";

const SECTION_ID = "11111111-1111-4111-8111-111111111111";
const REPORT_ID = "22222222-2222-4222-8222-222222222222";
const PROJECT_ID = "33333333-3333-4333-8333-333333333333";
const AUTHOR_ID = "44444444-4444-4444-8444-444444444444";
const OTHER_AUTHOR_ID = "55555555-5555-4555-8555-555555555555";
const ITEM_ID = "66666666-6666-4666-8666-666666666666";
const ITEM_STABLE_ID = "77777777-7777-4777-8777-777777777777";
const STAGE_ID = "88888888-8888-4888-8888-888888888888";

const mock: {
  pathname: string;
  searchParams: URLSearchParams;
  activationRef: { kind: "item"; stableId: string };
} = {
  pathname: `/reporter/report/${REPORT_ID}`,
  searchParams: new URLSearchParams(),
  activationRef: { kind: "item", stableId: ITEM_STABLE_ID },
};

vi.mock("next/navigation", () => ({
  usePathname: () => mock.pathname,
  useSearchParams: () => mock.searchParams,
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("../../../shared/hooks/query/use-query-error-handler", () => ({
  useQueryErrorHandler: () => undefined,
}));

vi.mock("./slide-layout/status-slide-deck", () => ({
  StatusSlideDeck: ({
    onRowActivate,
    toolbar,
  }: {
    onRowActivate?: (ref: { kind: "item"; stableId: string }) => void;
    toolbar?: ReactNode;
  }) => (
    <div data-testid="status-slide-deck" data-editable={String(onRowActivate !== undefined)}>
      {toolbar}
      <button
        type="button"
        data-testid="activate-row"
        onClick={() => onRowActivate?.(mock.activationRef)}
      >
        activate row
      </button>
    </div>
  ),
}));

vi.mock("../../report-sections", async () => {
  const actual =
    await vi.importActual<typeof import("../../report-sections")>("../../report-sections");
  return {
    ...actual,
    ItemEditDialog: ({
      open,
      item,
      onSave,
      onDelete,
    }: {
      open: boolean;
      item: KanbanItem | null;
      onSave: (item: KanbanItem) => void;
      onDelete?: () => void;
    }) =>
      open && item ? (
        <div data-testid="item-dialog">
          <span>{item.text}</span>
          <button
            type="button"
            data-testid="save-item"
            onClick={() => {
              onSave({ ...item, text: "Edited from slide" });
            }}
          >
            save
          </button>
          <button type="button" data-testid="delete-item" onClick={onDelete}>
            delete
          </button>
        </div>
      ) : null,
  };
});

vi.mock("../../review", () => ({
  RiskEditDialog: () => null,
}));

vi.mock("../../period", () => ({
  DecisionEditDialog: () => null,
}));

vi.mock("../../../shared/ui/dialogs/confirm-delete-dialog", () => ({
  ConfirmDeleteDialog: ({
    open,
    title,
    preview,
    onConfirm,
  }: {
    open: boolean;
    title: string;
    preview: string;
    onConfirm: () => void;
  }) =>
    open ? (
      <button type="button" data-testid="confirm-delete" onClick={onConfirm}>
        {title}: {preview}
      </button>
    ) : null,
}));

const session: SessionState = {
  user: {
    id: AUTHOR_ID,
    name: "Test Lead",
    email: "lead@example.com",
    role: "lead",
  },
  organization: null,
  isLoading: false,
  isAuthenticated: true,
};

function makeSection(overrides: ReportSectionFixture = {}): ReportSectionReadModel {
  return makeReportSectionFixture({
    reportSectionId: SECTION_ID,
    reportId: REPORT_ID,
    authorId: AUTHOR_ID,
    authorName: "Test Lead",
    authorRole: "lead",
    version: 1,
    status: "draft",
    submittedAt: null,
    projects: [
      {
        projectId: PROJECT_ID,
        projectName: "Test Product",
        trafficLight: "green",
        ownedStages: [
          {
            stageId: STAGE_ID,
            stageName: "Development",
            sortOrder: 3,
            status: "green",
          },
        ],
      },
    ],
    items: [
      {
        id: ITEM_ID,
        stableId: ITEM_STABLE_ID,
        projectId: PROJECT_ID,
        activityId: null,
        type: "current",
        text: "Existing item",
        tag: "general",
        workflowStatus: "in_progress",
        carriedOver: false,
        stageNames: ["Development"],
      },
    ],
    risks: [],
    decisions: [],
    activities: [],
    ...overrides,
  });
}

function makeHistoryEntry(section: ReportSectionReadModel): MyHistoryEntry {
  return {
    sectionId: section.reportSectionId,
    reportId: section.reportId,
    periodStart: new Date("2026-07-06T00:00:00.000Z"),
    periodEnd: new Date("2026-07-12T00:00:00.000Z"),
    deadline: null,
    reportStatus: "draft",
    sectionStatus: section.status,
    archived: false,
    submittedAt: section.submittedAt,
    publishedAt: null,
    itemCount: section.items.length,
    riskCount: section.risks.length,
    decisionCount: section.decisions.length,
    priorityCount: 0,
    productCount: section.projects.length,
  };
}

function renderHarness({
  section = makeSection(),
  readOnly = false,
  search = "",
  density,
  onDensityChange,
  recordOmissions,
  byPeriodQueryFn,
  pageHeading = false,
  activeQueryFn,
}: {
  readonly activeQueryFn?: () => unknown;
  readonly recordOmissions?: RecordOmissionSummary;
  readonly section?: ReportSectionReadModel;
  readonly readOnly?: boolean;
  readonly search?: string;
  readonly density?: "document" | "presentation";
  readonly onDensityChange?: (next: "document" | "presentation") => void;
  readonly byPeriodQueryFn?: (input: unknown) => unknown;
  readonly pageHeading?: boolean;
} = {}) {
  mock.searchParams = new URLSearchParams(search);
  const densityProps =
    density === undefined
      ? {}
      : {
          density,
          onDensityChange: onDensityChange ?? (() => undefined),
        };
  const { proxy, captured } = createMockTRPC([
    {
      path: ["reports", "getActive"],
      query: activeQueryFn ?? { reportId: REPORT_ID },
    },
    {
      path: ["reports", "myHistory"],
      query: () => [makeHistoryEntry(section)],
    },
    { path: ["reports", "saveDraft"], mutation: true },
    {
      path: ["leadForm", "byPeriod"],
      queryByInput: (input) => {
        if (byPeriodQueryFn) return byPeriodQueryFn(input);
        return {
          section,
          readOnly,
          canRequestReopen: false,
          ...(recordOmissions === undefined ? {} : { recordOmissions }),
        };
      },
    },
    { path: ["leadForm", "crossAuthors"], query: [] },
  ]);
  captured["reports.saveDraft"]?.mutationFn.mockResolvedValue(section);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <TRPCProxyContext.Provider value={proxy}>
          <SessionContext.Provider value={session}>{children}</SessionContext.Provider>
        </TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }

  render(
    <Wrapper>
      {pageHeading ? <h1>My Report</h1> : null}
      <LeadSlidesClient
        initialReportId={REPORT_ID}
        foreignContent={undefined}
        foreignContentPending={false}
        {...densityProps}
      />
    </Wrapper>,
  );
  return { captured, queryClient };
}

beforeEach(() => {
  mock.pathname = `/reporter/report/${REPORT_ID}`;
  mock.searchParams = new URLSearchParams();
  mock.activationRef = { kind: "item", stableId: ITEM_STABLE_ID };
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("LeadSlidesClient inline slide editing", () => {
  it("keeps a reversible density control in the standalone deck", async () => {
    renderHarness();
    await screen.findByTestId("status-slide-deck");
    const document = screen.getByRole("button", { name: "Document" });
    const presentation = screen.getByRole("button", {
      name: "Presentation",
    });

    expect(document).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(presentation);
    expect(presentation).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(document);
    expect(document).toHaveAttribute("aria-pressed", "true");
  });

  it("accepts shell-owned density without rendering a second deck toolbar", async () => {
    const onDensityChange = vi.fn();
    renderHarness({ density: "presentation", onDensityChange });
    await screen.findByTestId("status-slide-deck");

    expect(screen.queryByRole("group", { name: "Slide density" })).not.toBeInTheDocument();
    expect(screen.getByTestId("status-slide-deck")).toBeInTheDocument();
  });

  it("opens an own item row and saves through reports.saveDraft", async () => {
    const { captured } = renderHarness();
    await screen.findByTestId("status-slide-deck");

    expect(screen.getByTestId("status-slide-deck")).toHaveAttribute("data-editable", "true");
    fireEvent.click(screen.getByTestId("activate-row"));
    expect(screen.getByTestId("item-dialog")).toHaveTextContent("Existing item");

    fireEvent.click(screen.getByTestId("save-item"));

    const saveDraft = expectDefined(captured["reports.saveDraft"]);
    await waitFor(() => {
      expect(saveDraft.calls).toHaveLength(1);
    });
    expect(saveDraft.calls[0]).toEqual(
      expect.objectContaining({
        reportSectionId: SECTION_ID,
        version: 1,
        items: [
          expect.objectContaining({
            id: ITEM_ID,
            stableId: ITEM_STABLE_ID,
            projectId: PROJECT_ID,
            activityId: null,
            text: "Edited from slide",
          }),
        ],
      }),
    );
  });

  it("deletes an open item through confirmation and the draft save payload", async () => {
    const { captured } = renderHarness();
    await screen.findByTestId("status-slide-deck");

    fireEvent.click(screen.getByTestId("activate-row"));
    fireEvent.click(screen.getByTestId("delete-item"));
    expect(screen.getByTestId("confirm-delete")).toHaveTextContent("Delete item?: Existing item");

    fireEvent.click(screen.getByTestId("confirm-delete"));

    const saveDraft = expectDefined(captured["reports.saveDraft"]);
    await waitFor(() => {
      expect(saveDraft.calls).toHaveLength(1);
    });
    expect(saveDraft.calls[0]).toEqual(
      expect.objectContaining({
        reportSectionId: SECTION_ID,
        version: 1,
        items: [],
      }),
    );
  });

  it("does not bind row activation for a foreign author deck", async () => {
    renderHarness({ search: `authorId=${OTHER_AUTHOR_ID}` });
    await screen.findByTestId("status-slide-deck");

    expect(screen.getByTestId("status-slide-deck")).toHaveAttribute("data-editable", "false");
    fireEvent.click(screen.getByTestId("activate-row"));
    expect(screen.queryByTestId("item-dialog")).not.toBeInTheDocument();
  });

  it("tells the reader of a foreign deck which unfinished records it leaves out", async () => {
    renderHarness({
      search: `authorId=${OTHER_AUTHOR_ID}`,
      recordOmissions: { risks: 1, decisions: 0, unknown: false },
    });
    await screen.findByTestId("status-slide-deck");

    expect(screen.getByRole("note", { name: "Records not shown" })).toHaveTextContent(
      "The report is incomplete. Still being written: 1 unfinished risk.",
    );
  });

  it("shows no omission notice on the lead's own deck", async () => {
    renderHarness();
    await screen.findByTestId("status-slide-deck");

    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });

  it("does not bind row activation when byPeriod marks the section read-only", async () => {
    renderHarness({ readOnly: true });
    await screen.findByTestId("status-slide-deck");

    expect(screen.getByTestId("status-slide-deck")).toHaveAttribute("data-editable", "false");
  });

  it("does not bind row activation for a submitted section", async () => {
    renderHarness({ section: makeSection({ status: "submitted" }) });
    await screen.findByTestId("status-slide-deck");

    expect(screen.getByTestId("status-slide-deck")).toHaveAttribute("data-editable", "false");
  });

  it("shows a slides load failure with retry and open report under one page h1", async () => {
    const byPeriodQuery = vi.fn(() => Promise.reject(new Error("slides failed")));
    renderHarness({ byPeriodQueryFn: byPeriodQuery, pageHeading: true });

    expect(
      await screen.findByRole("heading", { name: "Slides could not load", level: 2 }),
    ).toBeVisible();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.queryByText(/no section/i)).toBeNull();
    expect(screen.getByRole("link", { name: "Open report" })).toHaveAttribute(
      "href",
      `/reporter/report/${REPORT_ID}`,
    );
    const callsBefore = byPeriodQuery.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(byPeriodQuery.mock.calls.length).toBeGreaterThan(callsBefore);
    });
  });

  it("keeps loaded slides with one stale notice when a refresh fails", async () => {
    let attempts = 0;
    let fail = false;
    const { queryClient } = renderHarness({
      byPeriodQueryFn: () => {
        attempts += 1;
        if (fail) return Promise.reject(new Error("slides refresh failed"));
        return {
          section: makeSection(),
          readOnly: false,
          canRequestReopen: false,
        };
      },
    });
    await screen.findByTestId("status-slide-deck");
    fail = true;
    await act(async () => {
      await queryClient.invalidateQueries().catch(() => undefined);
    });

    expect(screen.getByTestId("status-slide-deck")).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Slides could not load", level: 2 }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    const notice = await screen.findByTestId("stale-data-notice");
    expect(within(notice).getByRole("status")).toHaveTextContent(/\d{1,2}:\d{2}/u);
    const beforeRetry = attempts;
    fireEvent.click(within(notice).getByRole("button", { name: "Retry" }));
    await waitFor(() => {
      expect(attempts).toBeGreaterThan(beforeRetry);
    });
  });

  it("keeps the no-report state under a stale notice when a refresh fails", async () => {
    mock.pathname = "/reporter/slides";
    let fail = false;
    const { queryClient } = renderHarness({
      activeQueryFn: () => (fail ? Promise.reject(new Error("refresh failed")) : null),
    });
    await screen.findByText("No active slide");
    fail = true;
    await act(async () => {
      await queryClient.invalidateQueries().catch(() => undefined);
    });

    const notice = await screen.findByTestId("stale-data-notice");
    expect(within(notice).getByRole("button", { name: "Retry" })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Slides could not load", level: 2 }),
    ).not.toBeInTheDocument();
  });
});
