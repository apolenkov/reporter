// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { AppLocale } from "../../../../../i18n/config";
import { I18nProvider } from "../../../../../i18n/provider";
import { TRPCProxyContext } from "../../../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../../../test-utils/mock-trpc";
import type { AdminGroupView, AdminUserView } from "../../../model/admin-types/admin-types";
import { UsersTab } from "../users-tab";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({
    back: () => undefined,
    forward: () => undefined,
    refresh: () => undefined,
    replace: () => undefined,
    push: () => undefined,
    prefetch: () => undefined,
  }),
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const GROUP: AdminGroupView = {
  id: "g1",
  name: "Альфа",
  description: null,
  archived: false,
  headUserId: null,
};

const USER: AdminUserView = {
  id: "u1",
  name: "Иванова Алиса",
  lastName: "Иванова",
  firstName: "Алиса",
  middleName: null,
  position: "Тимлид",
  email: "alice@example.com",
  role: "lead",
  groupId: "g1",
  department: "Альфа",
  isActive: true,
};

function renderWithLocale(locale: AppLocale) {
  const { proxy } = createMockTRPC([
    { path: ["admin", "saveUser"], mutation: true },
    { path: ["admin", "deleteUser"], mutation: true },
    { path: ["admin", "deactivateUser"], mutation: true },
    { path: ["admin", "activateUser"], mutation: true },
    { path: ["admin", "snapshot"] },
    { path: ["admin", "getSettings"] },
    { path: ["admin", "getOrganization"] },
    { path: ["org", "getPublic"] },
    { path: ["auth", "me"] },
    { path: ["weeklyReport", "get"] },
  ]);
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  function Wrapper({ children }: { readonly children: ReactNode }) {
    return (
      <I18nProvider initialLocale={locale}>
        <QueryClientProvider client={qc}>
          <TRPCProxyContext.Provider value={proxy}>{children}</TRPCProxyContext.Provider>
        </QueryClientProvider>
      </I18nProvider>
    );
  }

  return render(<UsersTab users={[USER]} groups={[GROUP]} />, { wrapper: Wrapper });
}

afterEach(() => {
  cleanup();
});

describe("UsersTab — Russian screen", () => {
  it("renders Russian headings, search, role filter, role label, and actions", () => {
    renderWithLocale("ru");

    expect(screen.getByRole("heading", { name: "Пользователи" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Поиск пользователей…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Добавить пользователя" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Фильтр по\u00A0роли" })).toBeInTheDocument();
    expect(screen.getByText("Лид", { selector: "span" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Изменить: Иванова Алиса" })).toBeInTheDocument();
  });

  it("switches to English copy when locale is en", () => {
    renderWithLocale("en");

    expect(screen.getByRole("heading", { name: "Users" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search users…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add user" })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Filter by role" })).toBeInTheDocument();
  });
});
