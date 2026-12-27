import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../i18n/provider";
import { TRPCProxyContext } from "../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../test-utils/mock-trpc";
import NotFound from "../not-found";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/missing",
  useSearchParams: () => new URLSearchParams(),
}));

function visit(query: "pending" | (() => unknown), locale: "ru" | "en" = "en") {
  const { proxy } = createMockTRPC([
    { path: ["auth", "me"], query },
    { path: ["reports", "getActive"] },
    { path: ["reports", "myHistory"] },
    { path: ["leadForm", "byPeriod"] },
    { path: ["leadForm", "retainedIncompleteRecords"] },
    { path: ["leadForm", "statusOverview"] },
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <I18nProvider initialLocale={locale}>
      <QueryClientProvider client={client}>
        <TRPCProxyContext.Provider value={proxy}>
          <NotFound />
        </TRPCProxyContext.Provider>
      </QueryClientProvider>
    </I18nProvider>,
  );
  return client;
}

function expectGuestPage() {
  expect(screen.getByText("Weekly Report")).toBeVisible();
  expect(screen.queryByRole("banner")).toBeNull();
  expect(screen.getByRole("heading", { name: "Page not found" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Go to home" })).toHaveAttribute("href", "/");
  expect(screen.getByRole("main")).toHaveAttribute("tabindex", "-1");
  expect(screen.queryByRole("link", { name: "Latest report" })).toBeNull();
}

describe("NotFound", () => {
  it("shows the way home while the session is unresolved", () => {
    const client = visit("pending");
    expect(client.isFetching()).toBe(1);
    expectGuestPage();
  });

  it("keeps the missing page when the session request fails", async () => {
    const client = visit(() => Promise.reject(new Error("Unavailable")));
    await waitFor(() => {
      expect(client.getQueryCache().getAll()[0]?.state.status).toBe("error");
    });
    expectGuestPage();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders an app-styled 404 with a link home", async () => {
    const client = visit(() => null);
    await waitFor(() => {
      expect(client.isFetching()).toBe(0);
    });
    expectGuestPage();
  });

  it.each([
    ["lead", "/reporter/report"],
    ["viewer", "/reports/latest"],
    ["head", "/head/report"],
    ["admin", "/head/report"],
  ])("offers the %s their menu, latest report and history", async (role, href) => {
    const query = vi.fn(() => ({
      userId: "reader",
      role,
      name: "Test User",
      email: "reader@example.test",
    }));
    visit(query);
    expect(await screen.findByRole("banner")).toBeVisible();
    const main = within(screen.getByRole("main"));
    expect(main.getByRole("link", { name: "Latest report" })).toHaveAttribute("href", href);
    expect(main.getByRole("link", { name: "History" })).toHaveAttribute("href", "/reports");
    expect(main.getByRole("link", { name: "Go to home" })).toHaveAttribute("href", "/");
    expect(query).toHaveBeenCalledTimes(1);
  });

  it("renders Russian 404 copy when the active locale is ru", () => {
    visit(() => null, "ru");
    expect(screen.getByRole("heading", { name: "Страница не найдена" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "На главную" })).toHaveAttribute("href", "/");
  });
});
