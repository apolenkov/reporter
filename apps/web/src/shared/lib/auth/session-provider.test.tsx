import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  type QueryObserverOptions,
} from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { type UserSession, userSessionSchema } from "@weeklyreport/shared";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";
import { createMockTRPC } from "../../../test-utils/mock-trpc";
import { TRPCProxyContext } from "../trpc/trpc-context";
import { LAST_ROLE_STORAGE_KEY, readLastRole } from "./last-role";
import {
  SessionContext,
  SessionProvider,
  useOrganizationTimeZone,
  useSession,
} from "./session-provider";

const session = userSessionSchema.parse({
  userId: "a0000000-0000-4000-8000-000000000099",
  email: "head@example.test",
  name: "Synthetic Head",
  lastName: "Head",
  firstName: "Synthetic",
  middleName: "Operations",
  role: "head",
  activeReportId: "a0000000-0000-4000-8000-000000000001",
  activeReportSectionId: null,
  reportingGroupName: "Synthetic Group",
});
const clients: QueryClient[] = [];

function buildHarness(
  queryFn: () => UserSession | null | Promise<UserSession | null> = () => session,
  queryOptions: Pick<QueryObserverOptions, "retry" | "retryDelay"> = {
    retry: false,
  },
) {
  const { proxy } = createMockTRPC([
    { path: ["auth", "me"], query: queryFn },
    { path: ["reports", "getActive"] },
    { path: ["reports", "myHistory"] },
    { path: ["leadForm", "byPeriod"] },
    { path: ["leadForm", "retainedIncompleteRecords"] },
    { path: ["leadForm", "statusOverview"] },
  ]);
  const queryClient = new QueryClient({
    defaultOptions: { queries: queryOptions, mutations: { retry: false } },
  });
  clients.push(queryClient);
  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <TRPCProxyContext.Provider value={proxy}>
          <SessionProvider>{children}</SessionProvider>
        </TRPCProxyContext.Provider>
      </QueryClientProvider>
    );
  }
  return { Wrapper, queryClient };
}

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("NEXT_PUBLIC_AUTH_STUB", "true");
  window.localStorage.removeItem(LAST_ROLE_STORAGE_KEY);
});
afterEach(() => {
  onlineManager.setOnline(true);
  for (const client of clients) client.clear();
  clients.length = 0;
  window.localStorage.removeItem(LAST_ROLE_STORAGE_KEY);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("SessionProvider + useSession", () => {
  it.each([
    ["a signed-in person", session, "1"],
    ["a signed-out visitor", null, null],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("marks the browser only for %s", async (_who, answer, mark) => {
    window.localStorage.removeItem("weeklyreport:signedIn");
    const { Wrapper } = buildHarness(() => answer);
    const { result } = renderHook(() => useSession(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(window.localStorage.getItem("weeklyreport:signedIn")).toBe(mark);
  });

  it("returns loading state while auth.me is in flight", () => {
    const { Wrapper } = buildHarness(() => new Promise<UserSession>(() => undefined));
    const { result } = renderHook(() => useSession(), { wrapper: Wrapper });
    expect(result.current).toEqual({
      user: null,
      organization: null,
      isLoading: true,
      isAuthenticated: false,
    });
  });

  it("keeps loading while the retry after a failed first auth.me is paused offline", async () => {
    // Real producer: the first auth.me fails, then the browser goes offline
    // before the retry, so the query stays pending with fetchStatus "paused".
    const { Wrapper, queryClient } = buildHarness(
      () => {
        onlineManager.setOnline(false);
        return Promise.reject(new Error("auth.me unavailable"));
      },
      { retry: 1, retryDelay: 0 },
    );
    const { result } = renderHook(() => useSession(), { wrapper: Wrapper });

    await waitFor(() => {
      const [query] = queryClient.getQueryCache().getAll();
      expect(query?.state).toMatchObject({
        status: "pending",
        fetchStatus: "paused",
        fetchFailureCount: 1,
      });
    });
    expect(result.current).toEqual({
      user: null,
      organization: null,
      isLoading: true,
      isAuthenticated: false,
    });
  });

  it("returns authenticated state and persists the dev role hint when auth.me resolves", async () => {
    const { Wrapper } = buildHarness();
    const { result } = renderHook(() => useSession(), { wrapper: Wrapper });
    await waitFor(() => {
      expect(result.current.isAuthenticated).toBe(true);
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.user).toEqual({
      id: session.userId,
      name: session.name,
      lastName: session.lastName,
      firstName: session.firstName,
      middleName: session.middleName,
      email: session.email,
      role: session.role,
      reportingGroupName: session.reportingGroupName,
    });
    expect(readLastRole()).toEqual({
      role: session.role,
      email: session.email,
      name: session.name,
    });
  });

  it("hydrates organization onto SessionState when auth.me carries it", async () => {
    const organization = {
      shortName: "SYN",
      fullName: "Synthetic Organization",
      timeZone: "Asia/Yekaterinburg",
    };
    const { Wrapper } = buildHarness(() => userSessionSchema.parse({ ...session, organization }));
    const { result } = renderHook(() => useSession(), { wrapper: Wrapper });
    await waitFor(() => {
      expect(result.current.organization).toEqual(organization);
    });
  });

  it("reads the organization clock from the session through one hook", () => {
    const organization = {
      shortName: "SYN",
      fullName: "Synthetic Organization",
      timeZone: "Europe/Moscow",
    };
    const { result } = renderHook(() => useOrganizationTimeZone(), {
      wrapper: ({ children }: { readonly children: ReactNode }) => (
        <SessionContext.Provider
          value={{
            user: {
              id: session.userId,
              name: session.name,
              email: session.email,
              role: session.role,
            },
            organization,
            isLoading: false,
            isAuthenticated: true,
          }}
        >
          {children}
        </SessionContext.Provider>
      ),
    });
    expect(result.current).toBe("Europe/Moscow");
  });

  it("shows moments on UTC while the session is unresolved, not on the browser clock", () => {
    const { result } = renderHook(() => useOrganizationTimeZone());
    expect(result.current).toBe("UTC");
  });

  it("returns unauthenticated state when auth.me resolves with null", async () => {
    const { Wrapper } = buildHarness(() => null);
    const { result } = renderHook(() => useSession(), { wrapper: Wrapper });
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current).toEqual({
      user: null,
      organization: null,
      isLoading: false,
      isAuthenticated: false,
    });
  });

  it("blocks protected content and retries when auth.me fails", async () => {
    let attempts = 0;
    const { Wrapper } = buildHarness(() =>
      ++attempts === 1 ? Promise.reject(new Error("Synthetic network failure")) : session,
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<p>Protected report</p>, { wrapper: Wrapper });
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not verify your session.");
    expect(screen.queryByText("Protected report")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Protected report")).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it("keeps the page and its typed text when a later session check fails", async () => {
    let attempts = 0;
    const { Wrapper, queryClient } = buildHarness(() =>
      ++attempts === 1 ? session : Promise.reject(new Error("Synthetic network failure")),
    );
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(<input aria-label="Comment" />, { wrapper: Wrapper });
    await waitFor(() => {
      expect(readLastRole()?.role).toBe("head");
    });
    const field = screen.getByRole("textbox", { name: "Comment" });
    fireEvent.change(field, { target: { value: "Typed text" } });

    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: [["auth", "me"]] });
    });
    await waitFor(() => {
      expect(queryClient.getQueryCache().getAll()[0]?.state.status).toBe("error");
    });
    expect(attempts).toBe(2);
    expect(screen.getByRole("textbox", { name: "Comment" })).toBe(field);
    expect(field).toHaveValue("Typed text");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("renders Russian session-error copy when the active locale is ru", async () => {
    const { Wrapper } = buildHarness(() => Promise.reject(new Error("Synthetic network failure")));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(
      <I18nProvider initialLocale="ru">
        <Wrapper>
          <p>Protected report</p>
        </Wrapper>
      </I18nProvider>,
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Не удалось проверить сессию");
    expect(screen.getByRole("button", { name: "Попробовать снова" })).toBeInTheDocument();
  });

  it("throws a clear error when useSession() is called outside the provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(() => renderHook(() => useSession())).toThrow(
      /useSession must be used within <SessionProvider>/,
    );
  });
});

describe("SessionProvider first resolution for a non-authoring role", () => {
  const viewer = userSessionSchema.parse({ ...session, role: "viewer" });

  it("keeps the page mounted when nothing private is cached", async () => {
    const { Wrapper } = buildHarness(() => viewer);
    render(<p>Viewer page</p>, { wrapper: Wrapper });
    const mounted = screen.getByText("Viewer page");
    await waitFor(() => {
      expect(readLastRole()?.role).toBe("viewer");
    });
    expect(screen.getByText("Viewer page")).toBe(mounted);
    expect(screen.queryByText("Updating access…")).not.toBeInTheDocument();
  });

  it("clears drafts cached after load when the author is later demoted", async () => {
    let current: UserSession = session;
    const { Wrapper, queryClient } = buildHarness(() => current);
    const key = [["reports", "getActive"], { type: "query" }];
    render(<p>Viewer page</p>, { wrapper: Wrapper });
    await waitFor(() => {
      expect(readLastRole()?.role).toBe("head");
    });
    queryClient.setQueryData(key, { private: true });
    const mounted = screen.getByText("Viewer page");
    current = viewer;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: [["auth", "me"]] });
    });
    await waitFor(() => {
      expect(queryClient.getQueryData(key)).toBeUndefined();
    });
    expect(await screen.findByText("Viewer page")).not.toBe(mounted);
  });

  it.each(["loaded", "in flight"])(
    "clears a draft %s before a first resolution as viewer",
    async (state) => {
      const me = Promise.withResolvers<UserSession>();
      const { Wrapper, queryClient } = buildHarness(() => me.promise);
      const key = [["reports", "getActive"], { type: "query" }];
      render(<p>Viewer page</p>, { wrapper: Wrapper });
      const mounted = screen.getByText("Viewer page");
      if (state === "loaded") queryClient.setQueryData(key, { private: true });
      else {
        void queryClient
          .query({
            queryKey: key,
            queryFn: () => Promise.withResolvers<never>().promise,
          })
          .catch(() => undefined);
      }
      act(() => {
        me.resolve(viewer);
      });
      await waitFor(() => {
        expect(queryClient.getQueryCache().find({ queryKey: key })).toBeUndefined();
      });
      expect(await screen.findByText("Viewer page")).not.toBe(mounted);
    },
  );

  it("keeps the page mounted when a draft query was never fetched", async () => {
    const { Wrapper, queryClient } = buildHarness(() => viewer);
    // What a disabled observer leaves: an idle query without data.
    queryClient.getQueryCache().build(queryClient, {
      queryKey: [["reports", "myHistory"], { type: "infinite" }],
    });
    render(<p>Viewer page</p>, { wrapper: Wrapper });
    const mounted = screen.getByText("Viewer page");
    await waitFor(() => {
      expect(readLastRole()?.role).toBe("viewer");
    });
    expect(screen.getByText("Viewer page")).toBe(mounted);
  });

  it("shows that access is being updated while drafts are cleared", async () => {
    const { Wrapper, queryClient } = buildHarness(() => viewer);
    queryClient.setQueryData([["reports", "getActive"], { type: "query" }], { private: true });
    // Clearing starts by cancelling queries; an unanswered cancel keeps the notice on screen.
    vi.spyOn(queryClient, "cancelQueries").mockReturnValue(Promise.withResolvers<never>().promise);
    render(<p>Viewer page</p>, { wrapper: Wrapper });
    expect(await screen.findByRole("status")).toHaveTextContent("Updating access…");
    expect(screen.queryByText("Viewer page")).not.toBeInTheDocument();
  });

  it("still unmounts the page and clears drafts left in the cache", async () => {
    const { Wrapper, queryClient } = buildHarness(() => viewer);
    const key = [["reports", "getActive"], { type: "query" }];
    queryClient.setQueryData(key, { private: true });
    render(<p>Viewer page</p>, { wrapper: Wrapper });
    const mounted = screen.getByText("Viewer page");
    await waitFor(() => {
      expect(queryClient.getQueryData(key)).toBeUndefined();
    });
    expect(await screen.findByText("Viewer page")).not.toBe(mounted);
  });
});

describe("SessionProvider dev resume persistence boundary", () => {
  it.each(["false", "true"])(
    "does not persist personal resume data in production with auth stub %s",
    async (flag) => {
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("NEXT_PUBLIC_AUTH_STUB", flag);
      const write = vi.spyOn(Storage.prototype, "setItem");
      const { Wrapper } = buildHarness();
      const { result } = renderHook(() => useSession(), { wrapper: Wrapper });
      await waitFor(() => {
        expect(result.current.isAuthenticated).toBe(true);
      });
      // The bare signed-in mark holds no personal data; nothing else is written.
      expect(write.mock.calls).toEqual([["weeklyreport:signedIn", "1"]]);
      expect(window.localStorage.getItem(LAST_ROLE_STORAGE_KEY)).toBeNull();
    },
  );

  it("does not persist resume data when the development auth stub is disabled", async () => {
    vi.stubEnv("NEXT_PUBLIC_AUTH_STUB", "false");
    const { Wrapper } = buildHarness();
    const { result } = renderHook(() => useSession(), { wrapper: Wrapper });
    await waitFor(() => {
      expect(result.current.isAuthenticated).toBe(true);
    });
    expect(window.localStorage.getItem(LAST_ROLE_STORAGE_KEY)).toBeNull();
  });

  it("retains the enabled dev resume hint after the session becomes anonymous", async () => {
    let current: UserSession | null = session;
    const { Wrapper, queryClient } = buildHarness(() => current);
    const { result } = renderHook(() => useSession(), { wrapper: Wrapper });
    await waitFor(() => {
      expect(result.current.isAuthenticated).toBe(true);
    });
    const hint = readLastRole();
    expect(hint).toEqual({
      role: session.role,
      email: session.email,
      name: session.name,
    });
    current = null;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: [["auth", "me"]] });
    });
    await waitFor(() => {
      expect(result.current.isAuthenticated).toBe(false);
    });
    expect(readLastRole()).toEqual(hint);
  });
});
