// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";
import { SessionContext } from "../../../shared/lib/auth/session-provider";
import { TRPCProxyContext } from "../../../shared/lib/trpc/trpc-context";
import { createMockTRPC } from "../../../test-utils/mock-trpc";

vi.mock("../../../features/dashboard/ui/reopen-requests-card/use-dashboard-data", () => ({
  useDashboardData: () => ({
    reviewQ: { data: undefined, error: null, isError: false },
    reviewRecovery: { retry: vi.fn(), stalled: false },
    weeklyQ: { data: { status: "no-period" as const }, error: null, isError: false },
    weeklyRecovery: { retry: vi.fn(), stalled: false },
    activityQ: { data: undefined, error: null, isError: false },
    activityRecovery: { retry: vi.fn(), stalled: false },
    refreshDashboardData: vi.fn(),
    revokeAllMutation: { isPending: false, mutate: vi.fn() },
  }),
}));

import { QueryWrapper } from "../../../test-utils/query-wrapper";
import HeadDashboardPage from "./dashboard/page";

describe("Head routes Russian locale", () => {
  it("renders /head/dashboard empty-period screen in Russian", async () => {
    const { proxy } = createMockTRPC([
      { path: ["reports", "compiledHistory"], query: { entries: [], archiveCount: 0 } },
    ]);
    render(
      <I18nProvider initialLocale="ru">
        <SessionContext.Provider
          value={{
            user: {
              id: "head-test",
              name: "Synthetic Head",
              email: "head@example.invalid",
              role: "head",
            },
            organization: null,
            isLoading: false,
            isAuthenticated: true,
          }}
        >
          <TRPCProxyContext.Provider value={proxy}>
            {await HeadDashboardPage()}
          </TRPCProxyContext.Provider>
        </SessionContext.Provider>
      </I18nProvider>,
      { wrapper: QueryWrapper },
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Нет открытой недели" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Отчёт появится, когда администратор откроет неделю и лиды начнут его заполнять. Если вы ждёте открытия недели, обратитесь к администратору.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "История отчётов" })).toBeNull();
  });
});
