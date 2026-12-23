// @vitest-environment jsdom

import {
  dehydrate,
  type DehydratedState,
  type QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import type { JSX } from "react";
import { describe, expect, it } from "vitest";

import { makeQueryClient } from "./query-client";
import {
  ServerQueryHydrationBoundary,
  useWasQueryHydratedThisNavigation,
} from "./server-hydration-boundary";

function dehydratedState(client: QueryClient) {
  return dehydrate(client);
}

function Probe({ queryKey }: { readonly queryKey: readonly unknown[] }): JSX.Element {
  const client = useQueryClient();
  const hydrated = useWasQueryHydratedThisNavigation(client, queryKey);
  return <output data-testid="hydrated">{String(hydrated)}</output>;
}

function Secret({ queryKey }: { readonly queryKey: readonly unknown[] }): JSX.Element {
  const client = useQueryClient();
  const value = client.getQueryData<{ readonly value: string }>(queryKey);
  return <p data-testid="secret">{value?.value ?? "absent"}</p>;
}

function serverStateWithSession(ownerId: string, secret: string): DehydratedState {
  const server = makeQueryClient();
  server.setQueryData([["auth", "me"]], { userId: ownerId });
  server.setQueryData(["secret"], { value: secret });
  return dehydratedState(server);
}

describe("server hydration navigation tracker", () => {
  it("marks a query that arrived empty and was hydrated during render", () => {
    const state = dehydratedState(
      (() => {
        const server = makeQueryClient();
        server.setQueryData(["fresh"], { value: 1 }, { updatedAt: 100 });
        return server;
      })(),
    );
    render(
      <QueryClientProvider client={makeQueryClient()}>
        <ServerQueryHydrationBoundary state={state} ownerUserId={null}>
          <Probe queryKey={["fresh"]} />
        </ServerQueryHydrationBoundary>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("hydrated")).toHaveTextContent("true");
  });

  it("does not mark an older cached query that hydrates only after commit", () => {
    const server = makeQueryClient();
    server.setQueryData(["old"], { value: "new" }, { updatedAt: 200 });
    const state = dehydratedState(server);
    const browser = makeQueryClient();
    browser.setQueryData(["old"], { value: "old" }, { updatedAt: 100 });
    render(
      <QueryClientProvider client={browser}>
        <ServerQueryHydrationBoundary state={state} ownerUserId={null}>
          <Probe queryKey={["old"]} />
        </ServerQueryHydrationBoundary>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("hydrated")).toHaveTextContent("false");
  });
});

describe("server hydration session ownership", () => {
  it("does not hydrate another user's state into a cache whose auth.me belongs to someone else", () => {
    const state = serverStateWithSession("user-a", "draft-a");
    const browser = makeQueryClient();
    browser.setQueryData([["auth", "me"], { type: "query" }], { userId: "user-b" });
    const { unmount } = render(
      <QueryClientProvider client={browser}>
        <ServerQueryHydrationBoundary state={state} ownerUserId="user-a">
          <Secret queryKey={["secret"]} />
        </ServerQueryHydrationBoundary>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("secret")).toHaveTextContent("absent");
    expect(browser.getQueryData(["secret"])).toBeUndefined();

    // Remounting the same navigation state must not leak it either.
    unmount();
    render(
      <QueryClientProvider client={browser}>
        <ServerQueryHydrationBoundary state={state} ownerUserId="user-a">
          <Secret queryKey={["secret"]} />
        </ServerQueryHydrationBoundary>
      </QueryClientProvider>,
    );
    expect(screen.getByTestId("secret")).toHaveTextContent("absent");
    expect(browser.getQueryData(["secret"])).toBeUndefined();
  });

  it("does not hydrate private state after the session has ended", () => {
    const state = serverStateWithSession("user-a", "draft-a");
    const browser = makeQueryClient();
    browser.setQueryData([["auth", "me"], { type: "query" }], null);
    render(
      <QueryClientProvider client={browser}>
        <ServerQueryHydrationBoundary state={state} ownerUserId="user-a">
          <Secret queryKey={["secret"]} />
        </ServerQueryHydrationBoundary>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("secret")).toHaveTextContent("absent");
    expect(browser.getQueryData(["secret"])).toBeUndefined();
  });

  it("treats the last known person as current while a session check fails", () => {
    const state = serverStateWithSession("user-a", "draft-a");
    const browser = makeQueryClient();
    const authMe = [["auth", "me"], { type: "query" }];
    browser.setQueryData(authMe, { userId: "user-b" });
    browser
      .getQueryCache()
      .find({ queryKey: authMe })
      ?.setState({ status: "error", error: new Error("network unavailable") });
    render(
      <QueryClientProvider client={browser}>
        <ServerQueryHydrationBoundary state={state} ownerUserId="user-a">
          <Secret queryKey={["secret"]} />
        </ServerQueryHydrationBoundary>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("secret")).toHaveTextContent("absent");
    expect(browser.getQueryData(["secret"])).toBeUndefined();
  });

  it("does not put an answer back after the cache was cleared for a new role", () => {
    const state = serverStateWithSession("user-a", "draft-a");
    const browser = makeQueryClient();
    const page = () => (
      <QueryClientProvider client={browser}>
        <ServerQueryHydrationBoundary state={state} ownerUserId="user-a">
          <Secret queryKey={["secret"]} />
        </ServerQueryHydrationBoundary>
      </QueryClientProvider>
    );
    const first = render(page());
    expect(screen.getByTestId("secret")).toHaveTextContent("draft-a");

    act(() => {
      browser.clear();
    });
    first.rerender(page());
    act(() => {
      browser.setQueryData([["auth", "me"], { type: "query" }], {
        userId: "user-a",
        role: "viewer",
      });
    });
    first.rerender(page());
    expect(browser.getQueryData(["secret"])).toBeUndefined();

    first.unmount();
    render(page());
    expect(screen.getByTestId("secret")).toHaveTextContent("absent");
  });

  it("hydrates the state for the matching user", () => {
    const state = serverStateWithSession("user-a", "draft-a");
    const browser = makeQueryClient();
    browser.setQueryData([["auth", "me"], { type: "query" }], { userId: "user-a" });
    render(
      <QueryClientProvider client={browser}>
        <ServerQueryHydrationBoundary state={state} ownerUserId="user-a">
          <Secret queryKey={["secret"]} />
        </ServerQueryHydrationBoundary>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("secret")).toHaveTextContent("draft-a");
  });
});
