import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SessionContext } from "../../../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../../test-utils/mock-trpc";
import { LeadReportAssistantStore } from "../../../lead-report-assistant-store";
import { LeadForm } from "./lead-form";
import {
  AUTHOR_ID,
  type BuildOpts,
  CO_OWNER_ID,
  FOREIGN_DECISION_TEXT,
  FOREIGN_ITEM_TEXT,
  FOREIGN_RISK_TEXT,
  FULL_CONTENT_ROW,
  keyFor,
  makeHistoryEntry,
  makeSection,
  REPORT_ID,
  SECTION_ID,
  STATUS_ONLY_ROW,
} from "./lead-form-visibility.fixtures";

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

// Mutable search-params so a test can target a FOREIGN slides deck via
// `?authorId=`. Hoisted so the vi.mock factory can read it; reset in beforeEach.
const navState = vi.hoisted(() => ({
  searchParams: new URLSearchParams(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => navState.searchParams,
  usePathname: () => "/reporter/report",
}));

// jsdom in this test environment does not expose window.localStorage; the hook is
// exercised against an in-memory Storage stub (same approach as the hook test).
function installStorageStub(): void {
  const store = new Map<string, string>();
  const stub: Storage = {
    get length() {
      return store.size;
    },
    clear: () => {
      store.clear();
    },
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => [...store.keys()][i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
  };
  vi.stubGlobal("localStorage", stub);
  Object.defineProperty(window, "localStorage", {
    value: stub,
    configurable: true,
  });
}

function buildHarness(opts: BuildOpts = {}) {
  // Track every full-content queryFn invocation. This is the positive control
  // for the "no fetch in Mine only" assertion: Everyone must drive it > 0 so an
  // absent count proves the gate, not a broken harness.
  const contentFetch = vi.fn();

  const { proxy, captured } = createMockTRPC([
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
      query: () => ({ items: opts.seedHistory ? [makeHistoryEntry()] : [] }),
    },
    { path: ["reports", "saveDraft"], mutation: true },
    { path: ["reports", "submit"], mutation: true },
    {
      path: ["leadForm", "byPeriod"],
      query: () => ({
        section: makeSection(),
        readOnly: false,
        publishedLineage: { itemStableIds: [], decisionStableIds: [] },
      }),
    },
    { path: ["leadForm", "revoke"], mutation: true },
    { path: ["leadForm", "fillFrom"], mutation: true },
    { path: ["leadForm", "requestReopen"], mutation: true },
    { path: ["leadForm", "assistant"], mutation: true },
    { path: ["leadForm", "resolvePlan"], mutation: true },
    { path: ["leadForm", "restorePlan"], mutation: true },
    { path: ["leadForm", "promotePlan"], mutation: true },
    {
      path: ["ai", "availability"],
      query: { availability: "not_configured" },
    },
    { path: ["leadForm", "crossAuthors"], query: () => [STATUS_ONLY_ROW] },
    {
      path: ["leadForm", "viewSettings"],
      query: { unifiedActivityView: false },
    },
    {
      path: ["leadForm", "crossAuthorContent"],
      query: () => {
        contentFetch();
        return [FULL_CONTENT_ROW];
      },
    },
    { path: ["review", "dashboard"] },
    { path: ["archive", "list"] },
    { path: ["weeklyReport", "get"] },
    { path: ["admin", "snapshot"] },
    { path: ["admin", "getSettings"] },
  ]);

  if (opts.seedEveryone) {
    window.localStorage.setItem(keyFor(AUTHOR_ID, REPORT_ID), "everyone");
  }

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <TRPCProxyContext.Provider value={proxy}>
          <SessionContext.Provider
            value={{
              user: {
                id: AUTHOR_ID,
                name: "Test Lead",
                email: "lead@example.test",
                role: "lead",
              },
              organization: null,
              isLoading: false,
              isAuthenticated: true,
            }}
          >
            <LeadReportAssistantStore>{children}</LeadReportAssistantStore>
          </SessionContext.Provider>
        </TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }

  return { Wrapper, captured, queryClient, contentFetch };
}

beforeEach(() => {
  installStorageStub();
  navState.searchParams = new URLSearchParams();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("LeadForm — Record visibility: publish/export independence", () => {
  it("slides reuse the loaded Everyone content without another read", async () => {
    // The form owns the privileged read. Slides receive its settled result;
    // they must not issue a second cross-author query or hide the rows.
    const { Wrapper, contentFetch } = buildHarness({
      seedEveryone: true,
      seedHistory: true,
    });
    render(
      <Wrapper>
        <LeadForm mode="slides" />
      </Wrapper>,
    );
    expect(await screen.findByText(FOREIGN_DECISION_TEXT)).toBeInTheDocument();
    expect(screen.getByText(FOREIGN_ITEM_TEXT)).toBeInTheDocument();
    expect(screen.getByText(FOREIGN_RISK_TEXT)).toBeInTheDocument();
    expect(contentFetch).toHaveBeenCalledTimes(1);
  });

  it("foreign slides deck (?authorId) fires NO crossAuthorContent read even with persisted Everyone", async () => {
    // Foreign authorId slides deck keeps the content read disabled on the
    // toolbar host, regardless of the user's persisted Everyone toggle.
    navState.searchParams = new URLSearchParams(`authorId=${CO_OWNER_ID}`);
    const { Wrapper, contentFetch } = buildHarness({ seedEveryone: true });
    render(
      <Wrapper>
        <LeadForm mode="slides" />
      </Wrapper>,
    );
    await waitFor(() => {
      expect(screen.queryByText(FOREIGN_DECISION_TEXT)).toBeNull();
    });
    expect(contentFetch).not.toHaveBeenCalled();
  });
});
