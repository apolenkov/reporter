import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { TRPCClientError } from "@trpc/client";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import { logClientError } from "../../../../../../shared/lib/errors/client-error-reporting";
import { TRPCProxyContext } from "../../../../../../shared/lib/trpc/trpc-context";
import { expectDefined } from "../../../../../../test-utils/expect-defined.js";
import { createMockTRPC } from "../../../../../../test-utils/mock-trpc";
import { LeadReportAssistantStore } from "../../../lead-report-assistant-store";
import { makeLeadFormSectionFixture } from "../lead-form-loaded-inputs/lead-form-test-fixtures";
import { LeadForm } from "./lead-form";

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock("../../../../../../shared/lib/errors/client-error-reporting", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../../../../../shared/lib/errors/client-error-reporting")
  >()),
  logClientError: vi.fn(),
}));

// Mutable so a test can drive the addressed-route path (`/reporter/report/<id>`),
// which makes LeadSlidesClient resolve inReportMode=true. Vitest allows
// `mock`-prefixed outer vars inside a hoisted vi.mock factory.
const mockRoute = { pathname: "/reporter/report" };

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => mockRoute.pathname,
}));

const SECTION_ID = "11111111-1111-4111-8111-111111111111";
const REPORT_ID = "33333333-3333-4333-8333-333333333333";
const PROJECT_ID = "22222222-2222-4222-8222-222222222222";
const AUTHOR_ID = "44444444-4444-4444-8444-444444444444";

function makeSection(overrides: { status?: "draft" | "submitted" } = {}) {
  return makeLeadFormSectionFixture({
    reportSectionId: SECTION_ID,
    reportId: REPORT_ID,
    authorId: AUTHOR_ID,
    version: 1,
    status: overrides.status ?? ("draft" as const),
    projects: [
      {
        projectId: PROJECT_ID,
        projectName: "Test Product",
        trafficLight: "green" as const,
        // Owned stage so the SDLC pipeline renders an editable chip for dirty tests.
        ownedStages: [
          {
            stageId: "88888888-8888-4888-8888-888888888888",
            stageName: "Development",
            sortOrder: 3,
          },
        ],
        stageSet: [
          {
            stageId: "88888888-8888-4888-8888-888888888888",
            stageName: "Development",
            sortOrder: 3,
          },
        ],
      },
    ],
    items: [
      {
        id: "55555555-5555-4555-8555-555555555555",
        stableId: "5a5a5a5a-5a5a-4a5a-8a5a-5a5a5a5a5a5a",
        projectId: PROJECT_ID,
        type: "current" as const,
        text: "Existing item",
        stageNames: ["Development"],
        tag: "tag",
        workflowStatus: "in_progress" as const,
        carriedOver: false,
      },
    ],
    decisions: [
      {
        id: "66666666-6666-4666-8666-666666666666",
        stableId: "6a6a6a6a-6a6a-4a6a-8a6a-6a6a6a6a6a6a",
        productId: PROJECT_ID,
        text: "Existing decision",
        stageNames: ["Development"],
        owner: "Owner",
        impact: "Impact",
      },
    ],
  });
}

function buildHarness(
  opts: {
    sectionStatus?: "draft" | "submitted";
    byPeriodReadOnly?: boolean;
    canRequestReopen?: boolean;
    byPeriodQueryFn?: () => Promise<unknown>;
    myHistory?: readonly unknown[];
    unifiedActivityView?: boolean;
  } = {},
) {
  const { proxy, captured } = createMockTRPC([
    {
      path: ["ai", "availability"],
      query: { availability: "not_configured" },
    },
    {
      path: ["reports", "getActive"],
      query: {
        reportId: REPORT_ID,
        reportSectionId: SECTION_ID,
        authorName: "Test Lead",
        authorRole: "lead" as const,
      },
    },
    {
      path: ["reports", "myHistory"],
      query: { items: opts.myHistory ?? [] },
    },
    {
      path: ["reports", "saveDraft"],
      mutation: true,
    },
    {
      path: ["reports", "submit"],
      mutation: true,
    },
    {
      path: ["leadForm", "byPeriod"],
      query:
        opts.byPeriodQueryFn ??
        (() => ({
          section: makeSection(
            opts.sectionStatus === undefined ? {} : { status: opts.sectionStatus },
          ),
          readOnly: opts.byPeriodReadOnly ?? false,
          // Server-computed; defaults to false unless the section is submitted.
          canRequestReopen: opts.canRequestReopen ?? opts.sectionStatus === "submitted",
          publishedLineage: { itemStableIds: [], decisionStableIds: [] },
        })),
    },
    {
      path: ["leadForm", "viewSettings"],
      query: { unifiedActivityView: opts.unifiedActivityView ?? false },
    },
    {
      path: ["leadForm", "revoke"],
      mutation: true,
    },
    {
      path: ["leadForm", "fillFrom"],
      mutation: true,
    },
    {
      path: ["leadForm", "requestReopen"],
      mutation: true,
    },
    { path: ["leadForm", "assistant"], mutation: true },
    { path: ["leadForm", "resolvePlan"], mutation: true },
    { path: ["leadForm", "restorePlan"], mutation: true },
    { path: ["leadForm", "promotePlan"], mutation: true },
    {
      path: ["leadForm", "crossAuthors"],
      query: [],
    },
    {
      path: ["leadForm", "crossAuthorContent"],
      query: [],
    },
    { path: ["review", "dashboard"] },
    { path: ["archive", "list"] },
    { path: ["weeklyReport", "get"] },
    { path: ["admin", "snapshot"] },
    { path: ["admin", "getSettings"] },
  ]);

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <SessionContext.Provider
          value={{
            user: {
              id: AUTHOR_ID,
              name: "Test Lead",
              email: "lead@example.com",
              role: "lead",
            },
            organization: null,
            isLoading: false,
            isAuthenticated: true,
          }}
        >
          <TRPCProxyContext.Provider value={proxy}>
            <LeadReportAssistantStore>{children}</LeadReportAssistantStore>
          </TRPCProxyContext.Provider>
        </SessionContext.Provider>
      </QueryClientProvider>
    );
  }

  return { Wrapper, captured, queryClient };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  mockRoute.pathname = "/reporter/report";
});

describe("LeadForm mutation wiring", () => {
  it("submit success: invalidates caches, fires toast.success", async () => {
    const { Wrapper, captured, queryClient } = buildHarness();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    expectDefined(captured["reports.submit"]).mutationFn.mockResolvedValue({
      ...makeSection({ status: "submitted" }),
      version: 2,
    });

    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );
    expect(await screen.findByText("Autosaved")).toBeInTheDocument();

    // The submit flow lives in the draft module: toolbar Submit → confirm
    // dialog → confirm drives the mutation via mutateAsync; on success the
    // dialog module fires the toast and the seam invalidates the lead caches.
    act(() => {
      screen.getByRole("button", { name: "Submit" }).click();
    });
    const dialog = await screen.findByRole("alertdialog", {
      name: "Confirm submission",
    });
    act(() => {
      within(dialog)
        .getByRole("button", { name: /^Submit(?: and mark On Track)?$/ })
        .click();
    });

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith("Report submitted");
    });
    // invalidateLeadForm + invalidateDashboard + invalidateLeadHistory.
    expect(invalidateSpy.mock.calls.length).toBeGreaterThanOrEqual(3);
  });

  it("submit error: fires toast.error with the error message", async () => {
    const { Wrapper, captured } = buildHarness();
    expectDefined(captured["reports.submit"]).mutationFn.mockRejectedValue(
      new Error("Submit blew up"),
    );
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );
    expect(await screen.findByText("Autosaved")).toBeInTheDocument();

    act(() => {
      screen.getByRole("button", { name: "Submit" }).click();
    });
    const dialog = await screen.findByRole("alertdialog", {
      name: "Confirm submission",
    });
    act(() => {
      within(dialog)
        .getByRole("button", { name: /^Submit(?: and mark On Track)?$/ })
        .click();
    });

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith(
        "Submit failed. Check your connection and try again.",
      );
    });
  });

  it("submit after an autosave version bump carries the bumped version, not a stale closure", async () => {
    let serverVersion = 1;
    const { Wrapper, captured } = buildHarness({
      byPeriodQueryFn: () =>
        Promise.resolve({
          section: { ...makeSection(), version: serverVersion },
          readOnly: false,
          canRequestReopen: false,
          publishedLineage: { itemStableIds: [], decisionStableIds: [] },
        }),
    });
    // The success path reads `.version`; resolve a versioned read model so it
    // does not throw. The assertion targets the submit INPUT, not this value.
    const submitEntry = expectDefined(captured["reports.submit"]);
    submitEntry.mutationFn.mockResolvedValue({
      ...makeSection(),
      version: 6,
    });
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );
    expect(await screen.findByText("Autosaved")).toBeInTheDocument();
    const saveDraftEntry = expectDefined(captured["reports.saveDraft"]);
    saveDraftEntry.mutationFn.mockImplementation(() => {
      serverVersion = 5;
      return Promise.resolve({ ...makeSection(), version: serverVersion });
    });
    const editableChip = screen
      .getAllByRole("button")
      .find((button) =>
        /^(Planning|Analysis|Design|Development|Testing|DevOps|Support): (On track|No status)/.test(
          button.getAttribute("aria-label") ?? "",
        ),
      );
    // Load on the real clock; virtualize only the autosave debounce so RTL's
    // subsequent dialog waits do not share the fake-timer lifecycle.
    vi.useFakeTimers();
    act(() => {
      expectDefined(editableChip).click();
    });
    expect(
      screen.getByText(/^(Pending|Saving)…$/, { selector: '[role="status"]' }),
    ).toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(5000));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(saveDraftEntry.mutationFn).toHaveBeenCalledTimes(1);
    vi.useRealTimers();

    // Drive a real submit: toolbar Submit → confirm dialog → confirm.
    act(() => {
      screen.getByRole("button", { name: "Submit" }).click();
    });
    const dialog = await screen.findByRole("alertdialog", {
      name: "Confirm submission",
    });
    act(() => {
      within(dialog)
        .getByRole("button", { name: /^Submit(?: and mark On Track)?$/ })
        .click();
    });

    // Submit reads the CURRENT version (5) synchronously, not the
    // initially-loaded 1 captured in a stale closure.
    await waitFor(() => {
      expect(submitEntry.mutationFn.mock.calls.length).toBeGreaterThan(0);
    });
    const sent = submitEntry.mutationFn.mock.calls.at(-1)?.[0] as {
      version?: number;
    };
    expect(sent.version).toBe(5);
  });

  it("no unset own stages → the submit-confirm shows no warning", async () => {
    const seeded = makeSection();
    const withStatus = {
      ...seeded,
      projects: seeded.projects.map((p) => ({
        ...p,
        ownedStages: p.ownedStages.map((s) => ({
          ...s,
          status: "green" as const,
        })),
      })),
    };
    const { Wrapper } = buildHarness({
      byPeriodQueryFn: () =>
        Promise.resolve({
          section: withStatus,
          readOnly: false,
          canRequestReopen: false,
          publishedLineage: { itemStableIds: [], decisionStableIds: [] },
        }),
    });
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );
    expect(await screen.findByText("Autosaved")).toBeInTheDocument();

    act(() => {
      screen.getByRole("button", { name: "Submit" }).click();
    });
    const dialog = await screen.findByRole("alertdialog", {
      name: "Confirm submission",
    });
    expect(within(dialog).queryByText(/not set.*marked On Track/i)).not.toBeInTheDocument();
  });

  it("explicit red and yellow own stages survive submit without an unset warning", async () => {
    const seeded = makeSection();
    const withOrphan = {
      ...seeded,
      risks: [],
      projects: seeded.projects.map((p) => ({
        ...p,
        ownedStages: [
          ...p.ownedStages.map((stage) => ({
            ...stage,
            status: "red" as const,
          })),
          {
            stageId: "77777777-7777-4777-8777-777777777777",
            stageName: "Testing",
            sortOrder: 4,
            status: "yellow" as const,
          },
        ],
      })),
    };
    const { Wrapper, captured } = buildHarness({
      byPeriodQueryFn: () =>
        Promise.resolve({
          section: withOrphan,
          readOnly: false,
          canRequestReopen: false,
          publishedLineage: { itemStableIds: [], decisionStableIds: [] },
        }),
    });
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );
    expect(await screen.findByText("Autosaved")).toBeInTheDocument();

    act(() => {
      screen.getByRole("button", { name: "Submit" }).click();
    });
    const dialog = await screen.findByRole("alertdialog", {
      name: "Confirm submission",
    });
    expect(within(dialog).queryByText(/not set.*marked On Track/i)).not.toBeInTheDocument();

    act(() => {
      within(dialog)
        .getByRole("button", { name: /^Submit(?: and mark On Track)?$/ })
        .click();
    });
    const submitEntry = expectDefined(captured["reports.submit"]);
    await waitFor(() => {
      expect(submitEntry.mutationFn.mock.calls.length).toBeGreaterThan(0);
    });
    const sent = submitEntry.mutationFn.mock.calls.at(-1)?.[0] as {
      stageStatuses?: { status: string | null }[];
    };
    expect(sent.stageStatuses?.map((stage) => stage.status)).toEqual(["red", "yellow"]);
  });

  it("byPeriod load failure: the page offers a retry and logs the request, without a toast", async () => {
    const err = new TRPCClientError("INTERNAL_SERVER_ERROR");
    Object.defineProperty(err, "data", {
      value: {
        httpStatus: 500,
        code: "INTERNAL_SERVER_ERROR",
        requestId: "req-X",
      },
      configurable: true,
    });

    const { Wrapper } = buildHarness({
      byPeriodQueryFn: () => Promise.reject(err),
    });
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );

    expect(await screen.findByRole("button", { name: "Retry" })).toBeVisible();
    expect(toast.error).not.toHaveBeenCalled();
    expect(logClientError).toHaveBeenCalledWith(
      "leadForm.byPeriod.load_failed",
      err,
      expect.objectContaining({
        component: "LeadForm",
        procedure: "leadForm.byPeriod",
      }),
    );
  });

  it("byPeriod NOT_FOUND renders an accessible unavailable surface without a toast", async () => {
    const err = new TRPCClientError("No section found for user");
    Object.defineProperty(err, "data", {
      value: { httpStatus: 404, code: "NOT_FOUND" },
      configurable: true,
    });

    const { Wrapper } = buildHarness({
      byPeriodQueryFn: () => Promise.reject(err),
    });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      render(
        <Wrapper>
          <LeadForm />
        </Wrapper>,
      );

      expect(
        await screen.findByRole("heading", {
          name: /report section unavailable/i,
        }),
      ).toBeInTheDocument();
      expect(screen.getByText(/You have no section this week/)).toBeInTheDocument();
      expect(toast.error).not.toHaveBeenCalled();
      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
    }
  });

  it("changing a stage status marks the form dirty (autosave indicator changes from Autosaved)", async () => {
    // Stage chip click dirties via handleProductsChange → autosave pending.
    const { Wrapper } = buildHarness();
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );

    expect(await screen.findByText("Autosaved")).toBeInTheDocument();

    // Single click toggles On Track/unset; skip risk-floored chips (no-op).
    const editableChip = screen.getAllByRole("button").find((b) => {
      const label = b.getAttribute("aria-label") ?? "";
      return (
        /^(Planning|Analysis|Design|Development|Testing|DevOps|Support): (On track|No status)/.test(
          label,
        ) && b.getAttribute("aria-disabled") !== "true"
      );
    }) as HTMLButtonElement | undefined;
    expect(editableChip).toBeDefined();
    act(() => {
      expectDefined(editableChip).click();
    });

    // Wait for the dirty indicator to replace "Autosaved".
    await waitFor(() => {
      expect(
        screen.queryByText(/^(Pending|Saving)…$/, { selector: '[role="status"]' }),
      ).not.toBeNull();
    });

    expect(screen.queryByText("Autosaved")).toBeNull();
    expect(
      screen.getByText(/^(Pending|Saving)…$/, { selector: '[role="status"]' }),
    ).toBeInTheDocument();
  });

  it("same-payload refetch preserves unsaved local draft edits", async () => {
    let serverVersion = 1;
    const { Wrapper, queryClient } = buildHarness({
      byPeriodQueryFn: () =>
        Promise.resolve({
          section: { ...makeSection(), version: serverVersion },
          readOnly: false,
          canRequestReopen: false,
          publishedLineage: { itemStableIds: [], decisionStableIds: [] },
        }),
    });
    render(
      <Wrapper>
        <LeadForm />
      </Wrapper>,
    );
    expect(await screen.findByText("Autosaved")).toBeInTheDocument();

    const editableChip = screen.getAllByRole("button").find((button) => {
      const label = button.getAttribute("aria-label") ?? "";
      return (
        /^(Planning|Analysis|Design|Development|Testing|DevOps|Support): (On track|No status)/.test(
          label,
        ) && button.getAttribute("aria-disabled") !== "true"
      );
    }) as HTMLButtonElement | undefined;
    expect(editableChip).toBeDefined();
    act(() => {
      expectDefined(editableChip).click();
    });

    await waitFor(() => {
      expect(
        screen.queryByText(/^(Pending|Saving)…$/, { selector: '[role="status"]' }),
      ).not.toBeNull();
    });

    // React Query may refetch the same server payload while the local debounce
    // is still pending. That refetch must update the held version but must not
    // reseed the draft mirror and erase the unsaved edit.
    serverVersion = 2;
    await act(async () => {
      await queryClient.invalidateQueries();
    });

    expect(screen.queryByText("Autosaved")).toBeNull();
    expect(
      screen.getByText(/^(Pending|Saving)…$/, { selector: '[role="status"]' }),
    ).toBeInTheDocument();
  });
});
