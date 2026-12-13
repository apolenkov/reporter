// @vitest-environment jsdom
// Data-loading hook pins cover query enablement, visibility gating, purge, and
// redirects; end-to-end coverage stays in the LeadForm suites.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, waitFor } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  SessionProvider,
  useSession,
} from "../../../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import type { CrossAuthorContentRow } from "../../../../report-sections";
import { buildLeadFormLoadedViewModel } from "../../../../report-sections";
import { makeLeadFormSectionFixture } from "./lead-form-test-fixtures";
import { useLeadFormData } from "./use-lead-form-data";
import {
  buildTRPC,
  makeSection,
  OTHER_USER_ID,
  REPORT_ID,
  USER_ID,
} from "./use-lead-form-data.fixture";
import { foreignFixture, trustedViewer } from "./use-lead-form-data.fixtures";

const navState: {
  replace: ReturnType<typeof vi.fn>;
  searchParams: URLSearchParams;
} = {
  replace: vi.fn(),
  searchParams: new URLSearchParams(),
};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: navState.replace, push: vi.fn() }),
  useSearchParams: () => navState.searchParams,
}));

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

vi.mock(
  "../../../../../shared/lib/errors/client-error-reporting",
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import("../../../../../shared/lib/errors/client-error-reporting")
    >()),
    logClientError: vi.fn(),
  }),
);

// jsdom in this test environment does not expose window.localStorage, so the
// persisted-visibility path is exercised against an in-memory Storage stub
// (same recipe as use-record-visibility.test.ts).
function installStorageStub(): void {
  const store = new Map<string, string>();
  const stub: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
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

beforeEach(() => {
  vi.clearAllMocks();
  installStorageStub();
  navState.replace = vi.fn();
  navState.searchParams = new URLSearchParams();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("trusted identity loaded foreign projection", () => {
  it.each(["user", "role"] as const)(
    "never commits an earlier viewer's rows after a same-report %s change",
    async (change) => {
      window.localStorage.setItem(
        `leadRecordVisibility:${OTHER_USER_ID}:${REPORT_ID}`,
        "everyone",
      );
      let viewer = trustedViewer(USER_ID);
      const secondResponse =
        Promise.withResolvers<readonly CrossAuthorContentRow[]>();
      const section = makeLeadFormSectionFixture({
        ...makeSection(),
        projects: [
          {
            projectId: "80000000-0000-4000-8000-000000000001",
            projectName: "Synthetic Product",
            trafficLight: "green",
            ownedStages: [],
            stageSet: [],
          },
        ],
      });
      const trpc = buildTRPC(
        undefined,
        {},
        () => ({
          section,
          readOnly: false,
          canRequestReopen: false,
          publishedLineage: { itemStableIds: [], decisionStableIds: [] },
        }),
        () => viewer,
        () =>
          viewer.userId === USER_ID && viewer.role === "lead"
            ? foreignFixture("A private row")
            : secondResponse.promise,
      );
      const qc = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      let setVisibility: ((value: "mine" | "everyone") => void) | undefined;
      const commits: {
        viewer: string;
        role: string;
        rows: string[];
        hydrated: boolean;
        everyone: boolean;
        content: number;
        target: string | null;
      }[] = [];
      function Probe() {
        const session = useSession();
        const data = useLeadFormData({ isSlidesMode: false });
        const section = data.byPeriodData?.section;
        const projected = section
          ? buildLeadFormLoadedViewModel({
              active: section,
              draftSection: section,
              serverReadOnly: false,
              canRequestReopen: false,
              hasPendingReopen: false,
              publishedLineage: { itemStableIds: [], decisionStableIds: [] },
              history: [],
              crossAuthors: data.crossAuthors,
              foreignContent: data.foreignContent,
              isEveryone: data.isEveryone,
              visibilityHydrated: data.visibilityHydrated,
              isForeignSlidesDeck: data.isForeignSlidesDeck,
              isSubmitted: false,
              selectedPeriodId: REPORT_ID,
              showArchivePeriods: false,
            })
          : null;
        const rows =
          projected?.currentWeekItems
            .filter((item) => item.foreign)
            .map((item) => item.text) ?? [];
        useLayoutEffect(() => {
          setVisibility = data.setRecordVisibility;
          if (session.user)
            commits.push({
              viewer: session.user.id,
              role: session.user.role,
              rows,
              hydrated: data.visibilityHydrated,
              everyone: data.isEveryone,
              content: data.foreignContent?.length ?? -1,
              target: data.targetReportId,
            });
        });
        return null;
      }
      const rendered = render(
        <QueryClientProvider client={qc}>
          <TRPCProxyContext.Provider value={trpc.proxy}>
            <SessionProvider>
              <Probe />
            </SessionProvider>
          </TRPCProxyContext.Provider>
        </QueryClientProvider>,
      );
      await waitFor(() =>
        expect(
          commits.some(
            (commit) => commit.viewer === USER_ID && commit.hydrated,
          ),
        ).toBe(true),
      );
      act(() => setVisibility?.("everyone"));
      await waitFor(
        () =>
          expect(commits).toEqual(
            expect.arrayContaining([
              expect.objectContaining({ rows: ["A private row"] }),
            ]),
          ),
        { timeout: 1000 },
      );
      viewer =
        change === "user"
          ? trustedViewer(OTHER_USER_ID)
          : trustedViewer(USER_ID, "head");
      await act(async () => {
        await qc.refetchQueries({ queryKey: [["auth", "me"]] });
      });
      await waitFor(() =>
        expect(
          commits.some(
            (commit) =>
              commit.viewer === viewer.userId && commit.role === viewer.role,
          ),
        ).toBe(true),
      );
      const nextCommits = commits.filter(
        (commit) =>
          commit.viewer === viewer.userId && commit.role === viewer.role,
      );
      expect(nextCommits.length).toBeGreaterThan(0);
      expect(
        nextCommits.every((commit) => !commit.rows.includes("A private row")),
      ).toBe(true);
      secondResponse.resolve(foreignFixture("B authorized row"));
      if (change === "user")
        await waitFor(() =>
          expect(
            commits.some(
              (commit) =>
                commit.viewer === OTHER_USER_ID &&
                commit.rows.includes("B authorized row"),
            ),
          ).toBe(true),
        );
      rendered.unmount();
      qc.clear();
    },
  );
});
