// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeQueryState, type QueryStateInput } from "../../test-utils/query-state";

const sessionAnswerMock = vi.fn<() => QueryStateInput<{ role: string } | null | undefined>>();
const useSearchParamsMock = vi.fn<() => URLSearchParams>();

const STUB_ORG = { shortName: "Demo", fullName: "Example Software Department" };

vi.mock("@tanstack/react-query", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-query")>("@tanstack/react-query");
  return {
    ...actual,
    useQuery: (opts: { queryKey: readonly unknown[] }) => {
      const path = opts.queryKey[0];
      const isSession = Array.isArray(path) && path[0] === "auth";
      return makeQueryState<unknown>(isSession ? sessionAnswerMock() : { data: STUB_ORG });
    },
  };
});

vi.mock("next/navigation", () => ({ useSearchParams: () => useSearchParamsMock() }));

vi.mock("../../shared/lib/trpc/trpc-context", async () => {
  const { createMockTRPC } = await vi.importActual<typeof import("../../test-utils/mock-trpc")>(
    "../../test-utils/mock-trpc",
  );
  const { proxy } = createMockTRPC([
    { path: ["auth", "me"], query: null },
    { path: ["org", "getPublic"], query: null },
  ]);
  return { useTRPC: () => proxy };
});

vi.mock("../../features/landing", () => ({
  PulseBackground: () => null,
  PulseMark: () => null,
  Tagline: () => null,
}));

const ENDED = /Your session has ended/;
const NEUTRAL = /we will open the page you asked for/;

beforeEach(() => {
  // AUTH_STUB is read at module-eval time — set before importing the module.
  vi.stubEnv("NEXT_PUBLIC_AUTH_STUB", "false");
  vi.stubGlobal("location", { href: "http://localhost/", replace: vi.fn() });
  useSearchParamsMock.mockReturnValue(new URLSearchParams("next=%2Freports%2Fone"));
  window.localStorage.setItem("weeklyreport:signedIn", "1");
});

afterEach(() => {
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  sessionAnswerMock.mockReset();
  useSearchParamsMock.mockReset();
  window.localStorage.clear();
  window.sessionStorage.clear();
});

async function renderNotice(session: QueryStateInput<{ role: string } | null | undefined>) {
  sessionAnswerMock.mockReturnValue(session);
  const { LoginPageClient } = await import("./login-page.client");
  render(<LoginPageClient initialOrg={STUB_ORG} />);
  return screen.getByRole("status");
}

describe("The reason for sign-in in a browser that was signed in", () => {
  it.each([
    ["names the ended session once there is none", { data: null }, ENDED],
    ["waits for the session check", { data: undefined, isLoading: true }, NEUTRAL],
    ["stays neutral when the check fails", { data: undefined, error: new Error("boom") }, NEUTRAL],
    ["stays neutral with a live session", { data: { role: "head" } }, NEUTRAL],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("%s", async (_name, session, text) => {
    expect(await renderNotice(session)).toHaveTextContent(text);
  });

  it.each([
    ["counts the developer session as an answer", { data: { role: "admin" } }, ENDED],
    ["waits for the developer session check", { data: undefined, isLoading: true }, NEUTRAL],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("%s", async (_name, session, text) => {
    vi.stubEnv("NEXT_PUBLIC_AUTH_STUB", "true");
    expect(await renderNotice(session)).toHaveTextContent(text);
  });

  it("keeps the reason of the address whatever the session check says", async () => {
    useSearchParamsMock.mockReturnValue(
      new URLSearchParams("next=%2Freports%2Fone&reason=session-ended"),
    );
    expect(await renderNotice({ data: undefined, isLoading: true })).toHaveTextContent(ENDED);
  });
});

describe("A sign-out posted by the browser before the page script was ready", () => {
  it.each([
    [
      "forgets the mark on the plain address without a session",
      { query: "", session: { data: null }, mark: null },
    ],
    [
      "keeps the mark with a return address",
      { query: "next=%2Freports%2Fone", session: { data: null }, mark: "1" },
    ],
    [
      "keeps the mark with a live session",
      { query: "", session: { data: { role: "head" } }, mark: "1" },
    ],
    [
      "keeps the mark until the session check answers",
      { query: "", session: { data: undefined, isLoading: true }, mark: "1" },
    ],
    // Table-driven case: the callback arguments follow the case-tuple positions.
  ])("%s", async (_name, { query, session, mark }) => {
    useSearchParamsMock.mockReturnValue(new URLSearchParams(query));
    sessionAnswerMock.mockReturnValue(session);
    const { LoginPageClient } = await import("./login-page.client");
    render(<LoginPageClient initialOrg={STUB_ORG} />);
    expect(window.localStorage.getItem("weeklyreport:signedIn")).toBe(mark);
  });
});
