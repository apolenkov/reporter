import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../i18n/provider";
import NotFound from "../not-found";

const session = vi.fn((): { user: { role: string; name: string } | null; isLoading: boolean } => ({
  user: null,
  isLoading: false,
}));
vi.mock("../../shared/lib/auth/session-provider", () => ({
  SessionProvider: ({ children }: { readonly children: ReactNode }) => children,
  useSession: () => session(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/missing",
  useSearchParams: () => new URLSearchParams(),
}));

describe("NotFound", () => {
  afterEach(() => {
    session.mockReset();
  });

  it("renders an app-styled 404 with a link home", () => {
    render(<NotFound />);
    expect(screen.getByText("Weekly Report")).toBeVisible();
    expect(screen.queryByRole("banner")).toBeNull();
    expect(screen.getByRole("heading", { name: "Page not found" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to home" })).toHaveAttribute("href", "/");
  });

  it.each([
    ["lead", "/reporter/report"],
    ["viewer", "/reports/latest"],
    ["head", "/head/report"],
    ["admin", "/head/report"],
  ])("offers the %s their menu, latest report and history", (role, href) => {
    session.mockReturnValue({ user: { role, name: "Test User" }, isLoading: false });
    render(
      <QueryClientProvider client={new QueryClient()}>
        <NotFound />
      </QueryClientProvider>,
    );
    expect(screen.getByRole("banner")).toBeVisible();
    const main = within(screen.getByRole("main"));
    expect(main.getByRole("link", { name: "Latest report" })).toHaveAttribute("href", href);
    expect(main.getByRole("link", { name: "History" })).toHaveAttribute("href", "/reports");
    expect(main.queryByRole("link", { name: "Go to home" })).toBeNull();
  });

  it("renders Russian 404 copy when the active locale is ru", () => {
    render(
      <I18nProvider initialLocale="ru">
        <NotFound />
      </I18nProvider>,
    );
    expect(screen.getByRole("heading", { name: "Страница не найдена" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "На главную" })).toHaveAttribute("href", "/");
  });
});
