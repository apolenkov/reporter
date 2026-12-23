import type { UserSession } from "@weeklyreport/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const mocks = vi.hoisted(() => ({
  getServerQueryContext: vi.fn(),
  cookieGet: vi.fn(),
  headerGet: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: () => Promise.resolve({ get: mocks.cookieGet }),
  headers: () => Promise.resolve({ get: mocks.headerGet }),
}));
vi.mock("../query/server-query-context", () => ({
  getServerQueryContext: mocks.getServerQueryContext,
}));

import { makeQueryClient } from "../../lib/query/query-client";
import { makeTRPCProxy } from "../../lib/trpc/trpc";
import { resolveServerSession } from "./get-server-session";

const SESSION: UserSession = {
  userId: "a0000000-0000-4000-8000-000000000001",
  email: "head@example.test",
  name: "Head User",
  role: "head",
  activeReportId: null,
  activeReportSectionId: null,
};

function prefetchedContext(authMeData: UserSession | null) {
  const queryClient = makeQueryClient();
  const trpc = makeTRPCProxy(queryClient);
  queryClient.setQueryData(trpc.auth.me.queryOptions().queryKey, authMeData);
  return {
    queryClient,
    trpc,
    deadline: Date.now() + 1500,
  };
}

const fetchMock = vi.fn();

beforeEach(() => {
  mocks.getServerQueryContext.mockReset();
  mocks.cookieGet.mockReset();
  mocks.headerGet.mockReset();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("API_URL", "http://api.weeklyreport.test");
  vi.stubEnv("AUTH_DEV_MODE", "false");
  vi.stubEnv("AUTH_DEV_MODE_ALLOW_TEST", "false");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("resolveServerSession with a prefetched request context", () => {
  it("uses the prefetched auth.me answer without another API call", async () => {
    mocks.getServerQueryContext.mockResolvedValue(prefetchedContext(SESSION));

    await expect(resolveServerSession()).resolves.toEqual({
      status: "authenticated",
      session: SESSION,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports anonymous from a prefetched null auth.me without falling back to fetch", async () => {
    mocks.getServerQueryContext.mockResolvedValue(prefetchedContext(null));

    await expect(resolveServerSession()).resolves.toEqual({ status: "anonymous" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falls back to a direct request when no shared context exists", async () => {
    mocks.getServerQueryContext.mockResolvedValue(null);
    mocks.cookieGet.mockReturnValue(undefined);

    await expect(resolveServerSession()).resolves.toEqual({ status: "anonymous" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
