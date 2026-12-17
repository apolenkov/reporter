// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { I18nProvider } from "../../../i18n/provider";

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

import HeadDashboardPage from "./dashboard/page";

describe("Head routes Russian locale", () => {
  it("renders /head/dashboard empty-period screen in Russian", () => {
    render(
      <I18nProvider initialLocale="ru">
        <HeadDashboardPage />
      </I18nProvider>,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Панель руководителя" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Нет активного отчётного периода")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Попросите администратора открыть новый период, чтобы начать сбор статус-отчётов.",
      ),
    ).toBeInTheDocument();
  });
});
